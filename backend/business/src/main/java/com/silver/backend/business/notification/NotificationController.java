package com.silver.backend.business.notification;

import com.silver.backend.business.HttpReplies;
import com.silver.backend.business.RequestContext;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {
    @Autowired private NotificationService service;

    @GetMapping
    public ResponseEntity<?> list(@RequestParam(required = false) String status,
            @RequestParam(required = false) String cursor,@RequestParam(required = false) Integer limit,
            HttpServletRequest req) {
        return HttpReplies.ok(req, service.list(RequestContext.viewer(req), status, cursor, limit));
    }

    @GetMapping("/unread-count")
    public ResponseEntity<?> unread(HttpServletRequest req) {
        return HttpReplies.ok(req, service.unread(RequestContext.viewer(req)));
    }

    @PutMapping("/{notificationId}/read")
    public ResponseEntity<?> read(@PathVariable String notificationId,HttpServletRequest req) {
        return HttpReplies.ok(req, service.read(RequestContext.viewer(req), notificationId));
    }

    @PutMapping("/read-all")
    public ResponseEntity<?> readAll(HttpServletRequest req) {
        return HttpReplies.ok(req, service.readAll(RequestContext.viewer(req)));
    }
}
