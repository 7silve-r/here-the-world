package com.silver.backend.business.admin;

import com.silver.backend.business.HttpReplies;
import com.silver.backend.business.RequestContext;
import com.silver.backend.business.dto.AdminReasonInput;
import com.silver.backend.business.dto.WorkFeaturedInput;
import com.silver.backend.business.system.Requests;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminContentController {
    @Autowired private AdminContentService service;
    @Autowired private Requests requests;

    @GetMapping("/works")
    public ResponseEntity<?> works(@RequestParam(name = "q", required = false) String q,
            @RequestParam(name = "ownerId", required = false) String owner,
            @RequestParam(name = "cursor", required = false) String cursor,
            @RequestParam(name = "limit", required = false) Integer limit, HttpServletRequest request) {
        return HttpReplies.ok(request, service.works(RequestContext.viewer(request), q, owner, cursor, limit));
    }

    @GetMapping("/comments")
    public ResponseEntity<?> comments(@RequestParam(name = "q", required = false) String q,
            @RequestParam(name = "workId", required = false) String work,
            @RequestParam(name = "userId", required = false) String user,
            @RequestParam(name = "cursor", required = false) String cursor,
            @RequestParam(name = "limit", required = false) Integer limit, HttpServletRequest request) {
        return HttpReplies.ok(request, service.comments(RequestContext.viewer(request), q, work, user, cursor, limit));
    }

    @PostMapping("/works/{workId}/delete")
    public ResponseEntity<?> deleteWork(@PathVariable("workId") String id,
            @RequestHeader(name = "If-Match", required = false) String version,
            @RequestBody Map<String, Object> body, HttpServletRequest request) {
        var input = requests.decode("AdminReasonInput", body, AdminReasonInput.class);
        return HttpReplies.ok(request, service.deleteWork(RequestContext.viewer(request), id, version,
                input.reason(), (String) request.getAttribute("requestId")));
    }

    @PutMapping("/works/{workId}/featured")
    public ResponseEntity<?> feature(@PathVariable("workId") String id,
            @RequestHeader(name = "If-Match", required = false) String version,
            @RequestBody Map<String, Object> body, HttpServletRequest request) {
        var input = requests.decode("WorkFeaturedInput", body, WorkFeaturedInput.class);
        return HttpReplies.reply(request, service.feature(RequestContext.viewer(request), id, version,
                input, (String) request.getAttribute("requestId")));
    }

    @PostMapping("/comments/{commentId}/delete")
    public ResponseEntity<?> deleteComment(@PathVariable("commentId") String id,
            @RequestBody Map<String, Object> body, HttpServletRequest request) {
        var input = requests.decode("AdminReasonInput", body, AdminReasonInput.class);
        return HttpReplies.ok(request, service.deleteComment(RequestContext.viewer(request), id,
                input.reason(), (String) request.getAttribute("requestId")));
    }
}
