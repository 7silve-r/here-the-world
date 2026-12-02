package com.silver.backend;

import com.silver.backend.business.admin.AdminReportService;
import com.silver.backend.business.dto.ReportInput;
import com.silver.backend.business.dto.ReportReviewInput;
import com.silver.backend.business.persistence.WorkRow;
import com.silver.backend.business.persistence.mapper.WorkMapper;
import com.silver.backend.business.report.ReportService;
import com.silver.backend.common.ApiException;
import com.silver.backend.common.Values;
import com.silver.backend.common.Viewer;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ReportConcurrencyIT extends MysqlTestSupport {
    @Test
    void duplicateSubmissionAcrossNodes() throws Exception {
        String user=user(),work=work(user);var viewer=new Viewer(user,null);
        var input=new ReportInput("WORK",work,"核查内容");
        var results=race(()->create(first.getBean(ReportService.class),viewer,input),
                ()->create(second.getBean(ReportService.class),viewer,input));
        assertTrue(results.contains("CREATED"));assertTrue(results.contains("REPORT_ALREADY_PENDING"));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM reports WHERE work_id=?",Integer.class,work));
    }

    @Test
    void oneAdministratorHandlesTheReport() throws Exception {
        String reporter=user(),work=work(reporter),a=user(),b=user();
        jdbc.update("UPDATE users SET role='ADMIN' WHERE id IN (?,?)",a,b);
        String id=first.getBean(ReportService.class).create(new Viewer(reporter,null),new ReportInput("WORK",work,"核查")).id();
        var results=race(()->review(first.getBean(AdminReportService.class),a,id),
                ()->review(second.getBean(AdminReportService.class),b,id));
        assertTrue(results.contains("DISMISSED"));assertTrue(results.contains("REPORT_ALREADY_HANDLED"));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs WHERE target_id=?",Integer.class,id));
    }

    private String create(ReportService service,Viewer viewer,ReportInput input) {
        try {service.create(viewer,input);return "CREATED";}catch(ApiException failure){assertEquals(409,failure.status);return failure.code;}
    }
    private String review(AdminReportService service,String user,String id) {
        try{return service.review(new Viewer(user,null),id,null,new ReportReviewInput("DISMISS","核查完成"),"test").status();}
        catch(ApiException failure){assertEquals(409,failure.status);return failure.code;}
    }
    private String work(String owner) {
        var row=new WorkRow();row.setId(Values.id());row.setOwnerId(owner);row.setKind("TEXT");row.setStatus("PUBLISHED");
        row.setTitle("举报并发测试");row.setBody("正文");row.setVersion(1);row.setCreatedAt(Values.now());row.setUpdatedAt(Values.now());row.setPublishedAt(Values.now());
        first.getBean(WorkMapper.class).insert(row);return row.getId();
    }
}
