package com.silver.backend.business.report;

import com.silver.backend.business.HttpReplies;
import com.silver.backend.business.RequestContext;
import com.silver.backend.business.admin.AdminReportService;
import com.silver.backend.business.dto.ReportInput;
import com.silver.backend.business.dto.ReportReviewInput;
import com.silver.backend.business.system.RequestControl;
import com.silver.backend.business.system.Requests;
import com.silver.backend.common.Reply;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class ReportController {
    @Autowired private ReportService service;
    @Autowired private AdminReportService admin;
    @Autowired private RequestControl control;
    @Autowired private Requests requests;

    @PostMapping("/reports")
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body,
            @RequestHeader(value = "Idempotency-Key", required = false) String key, HttpServletRequest req) {
        var input = requests.decode("ReportInput", body, ReportInput.class);
        var viewer = RequestContext.viewer(req);
        String user = viewer.requiredUser();
        control.limit("report-source", req.getRemoteAddr(), 30, 3600);
        control.limit("report-account", user, 10, 3600);
        return HttpReplies.reply(req, control.idempotency(user, "/reports", key, body,
                () -> Reply.of(201, service.create(viewer, input))));
    }

    @GetMapping("/me/reports")
    public ResponseEntity<?> mine(@RequestParam(required = false) String status,
            @RequestParam(required = false) String targetType, @RequestParam(required = false) String cursor,
            @RequestParam(required = false) Integer limit, HttpServletRequest req) {
        return HttpReplies.ok(req, service.list(RequestContext.viewer(req), true, status, targetType, cursor, limit));
    }

    @GetMapping("/me/reports/{reportId}")
    public ResponseEntity<?> get(@PathVariable String reportId, HttpServletRequest req) {
        return HttpReplies.ok(req, service.get(RequestContext.viewer(req), reportId));
    }

    @GetMapping("/admin/reports")
    public ResponseEntity<?> list(@RequestParam(required = false) String status,
            @RequestParam(required = false) String targetType, @RequestParam(required = false) String cursor,
            @RequestParam(required = false) Integer limit, HttpServletRequest req) {
        return HttpReplies.ok(req, service.list(RequestContext.viewer(req), false, status, targetType, cursor, limit));
    }

    @PatchMapping("/admin/reports/{reportId}")
    public ResponseEntity<?> review(@PathVariable String reportId, @RequestBody Map<String, Object> body,
            @RequestHeader(value = "If-Match", required = false) String ifMatch, HttpServletRequest req) {
        return HttpReplies.ok(req, admin.review(RequestContext.viewer(req), reportId, ifMatch,
                requests.decode("ReportReviewInput", body, ReportReviewInput.class),
                (String) req.getAttribute("requestId")));
    }
}
