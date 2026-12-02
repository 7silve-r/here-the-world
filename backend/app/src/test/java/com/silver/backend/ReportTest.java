package com.silver.backend;

import com.silver.backend.business.admin.AdminReportService;
import com.silver.backend.business.dto.CommentInput;
import com.silver.backend.business.dto.ReportReviewInput;
import com.silver.backend.business.interaction.InteractionService;
import com.silver.backend.business.persistence.UserRow;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.business.work.WorkService;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import java.util.List;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

class ReportTest extends AdminTestSupport {
    @Autowired private AdminReportService reviews;
    @Autowired private InteractionService interactions;
    @Autowired private WorkService works;
    @Autowired private WorkMapper workMapper;

    @Test
    void submitsAndScopesReports() throws Exception {
        var owner = account("USER"); var reporter = account("USER"); var stranger = account("USER");
        String work = work(owner, true), key = Values.id();
        var body = input("WORK", work);
        String id = (String) call(create(reporter, body, key), 201).get("id");
        assertEquals(id, call(create(reporter, body, key), 201).get("id"));
        call(create(reporter, body, Values.id()), 409);
        call(create(reporter, Map.of("targetType","WORK","targetId",work,"reason","different"),key),409);
        assertEquals("PENDING", call(get("/api/v1/me/reports/" + id).header("Authorization",bearer(reporter)),200).get("status"));
        call(get("/api/v1/me/reports/" + id).header("Authorization",bearer(stranger)),404);
        assertFalse(json.write(call(get("/api/v1/me/reports").header("Authorization",bearer(stranger)),200)).contains(id));
        call(get("/api/v1/admin/reports").header("Authorization",bearer(reporter)),403);
        call(post("/api/v1/reports").contentType("application/json").content(json.write(body)),401);
    }

    @Test
    void validatesTargetsAndBody() throws Exception {
        var reporter = account("USER");
        String draft = work(reporter, false);
        call(create(reporter,input("WORK",draft),Values.id()),404);
        call(create(reporter,input("COMMENT",Values.id()),Values.id()),404);
        String published = work(reporter,true);
        for (var body : List.of(Map.of("targetType","OTHER","targetId",published,"reason","bad"),
                Map.of("targetType","WORK","targetId",published,"reason"," "),
                Map.of("targetType","WORK","targetId",published,"reason","x".repeat(501)),
                Map.of("targetType","WORK","targetId",published,"reason","ok","status","RESOLVED"))) {
            call(create(reporter,body,Values.id()),422);
        }
    }

    @Test
    void deletesAndAuditsAtomically() throws Exception {
        var owner=account("USER"); var reporter=account("USER"); var admin=account("ADMIN");
        String work=work(owner,true);
        String id=(String)call(create(reporter,input("WORK",work),Values.id()),201).get("id");
        call(review(admin,id,"DELETE",null),428);
        call(review(admin,id,"DELETE","\"v1\""),412);
        var result=call(review(admin,id,"DELETE","\"v2\""),200);
        assertEquals("RESOLVED",result.get("status")); assertNull(result.get("target"));
        assertNull(workMapper.get(work));
        assertNull(jdbc.queryForObject("SELECT pending_key FROM reports WHERE id=?",String.class,id));
        assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs WHERE target_id IN (?,?)",Integer.class,id,work));
        call(review(admin,id,"DELETE","\"v2\""),409);
    }

    @Test
    void dismissAllowsAnotherReport() throws Exception {
        var user=account("USER"); var admin=account("ADMIN"); String work=work(user,true);
        String first=(String)call(create(user,input("WORK",work),Values.id()),201).get("id");
        call(review(admin,first,"CLOSE",null),409);
        assertEquals("DISMISSED",call(review(admin,first,"DISMISS",null),200).get("status"));
        assertNotEquals(first,call(create(user,input("WORK",work),Values.id()),201).get("id"));
        assertNotNull(workMapper.get(work));
    }

    @Test
    void removesCommentThread() throws Exception {
        var owner=account("USER"); var reporter=account("USER"); var admin=account("ADMIN");
        String work=work(owner,true); var viewer=new Viewer(owner.getId(),null);
        var root=interactions.createComment(viewer,work,new CommentInput("root"));
        interactions.createReply(new Viewer(reporter.getId(),null),root.id(),new CommentInput("reply"));
        var created=call(create(reporter,input("COMMENT",root.id()),Values.id()),201);
        assertTrue(json.write(created.get("target")).contains("rootComment"));
        call(review(admin,(String)created.get("id"),"DELETE",null),200);
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM comments WHERE work_id=?",Integer.class,work));
    }

    @Test
    void closesMissingContent() throws Exception {
        var user=account("USER"); var admin=account("ADMIN"); String work=work(user,true);
        String id=(String)call(create(user,input("WORK",work),Values.id()),201).get("id");
        works.delete(new Viewer(user.getId(),null),work,"\"v2\"");
        call(review(admin,id,"DELETE","\"v2\""),409);
        var result=call(review(admin,id,"CLOSE",null),200);
        assertEquals("RESOLVED",result.get("status")); assertNull(result.get("target"));
    }

    @Test
    void auditFailureRollsBack() throws Exception {
        var user=account("USER"); var admin=account("ADMIN"); String work=work(user,true);
        String id=(String)call(create(user,input("WORK",work),Values.id()),201).get("id");
        jdbc.execute("ALTER TABLE admin_audit_logs ADD CONSTRAINT reject_report_test CHECK(NOT(action='REPORT_RESOLVED' AND target_id='"+id+"'))");
        try {
            assertThrows(RuntimeException.class,()->reviews.review(new Viewer(admin.getId(),null),id,"\"v2\"",
                    new ReportReviewInput("DELETE","test"),"test-report"));
            assertNotNull(workMapper.get(work));
            assertEquals("PENDING",jdbc.queryForObject("SELECT status FROM reports WHERE id=?",String.class,id));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs WHERE target_id IN (?,?)",Integer.class,id,work));
        } finally { jdbc.execute("ALTER TABLE admin_audit_logs DROP CONSTRAINT reject_report_test"); }
    }

    @Test
    void paginatesAndBindsIdentity() throws Exception {
        var user=account("USER"); var other=account("USER");
        for(int i=0;i<3;i++) call(create(user,input("WORK",work(user,true)),Values.id()),201);
        var first=call(get("/api/v1/me/reports").param("limit","1").header("Authorization",bearer(user)),200);
        String cursor=(String)first.get("nextCursor"); assertNotNull(cursor);
        var second=call(get("/api/v1/me/reports").param("limit","1").param("cursor",cursor).header("Authorization",bearer(user)),200);
        assertNotEquals(first.get("items"),second.get("items"));
        call(get("/api/v1/me/reports").param("cursor",cursor).header("Authorization",bearer(other)),400);
        call(get("/api/v1/me/reports").param("cursor",cursor).param("status","RESOLVED").header("Authorization",bearer(user)),400);
        call(get("/api/v1/me/reports").param("status","unknown").header("Authorization",bearer(user)),400);
    }

    @Test
    void limitsRepeatedSubmissions() throws Exception {
        var user=account("USER"); String work=work(user,true);
        call(create(user,input("WORK",work),Values.id()),201);
        for(int i=1;i<10;i++) call(create(user,input("WORK",work),Values.id()),409);
        call(create(user,input("WORK",work),Values.id()),429);
    }

    private Map<String,String> input(String type,String id) { return Map.of("targetType",type,"targetId",id,"reason","请检查内容"); }
    private MockHttpServletRequestBuilder create(UserRow user,Map<String,String> body,String key) {
        return post("/api/v1/reports").header("Authorization",bearer(user)).header("Idempotency-Key",key)
                .with(req->{req.setRemoteAddr("198.51.100."+Math.floorMod(user.getId().hashCode(),200));return req;})
                .contentType("application/json").content(json.write(body));
    }
    private MockHttpServletRequestBuilder review(UserRow admin,String id,String decision,String version) {
        var request=patch("/api/v1/admin/reports/"+id).header("Authorization",bearer(admin))
                .contentType("application/json").content(json.write(Map.of("decision",decision,"reason","核查完成")));
        if(version!=null)request.header("If-Match",version);return request;
    }
    private Map<String,Object> call(MockHttpServletRequestBuilder request,int expected)throws Exception {
        var response=mvc.perform(request).andReturn().getResponse();
        assertEquals(expected,response.getStatus(),response.getContentAsString());
        return expected<300?data(response.getContentAsString()):Map.of();
    }
}
