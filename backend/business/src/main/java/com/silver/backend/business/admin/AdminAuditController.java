package com.silver.backend.business.admin;

import com.silver.backend.business.HttpReplies;
import com.silver.backend.business.RequestContext;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminAuditController {
    @Autowired private AdminAuditService service;

    @GetMapping("/audit-logs")
    public ResponseEntity<?> list(
            @RequestParam(name = "action", required = false) String action,
            @RequestParam(name = "targetType", required = false) String targetType,
            @RequestParam(name = "actorId", required = false) String actorId,
            @RequestParam(name = "targetId", required = false) String targetId,
            @RequestParam(name = "cursor", required = false) String cursor,
            @RequestParam(name = "limit", required = false) Integer limit,
            HttpServletRequest request) {
        return HttpReplies.ok(request, service.list(RequestContext.viewer(request), action, targetType,
                actorId, targetId, cursor, limit));
    }
}
