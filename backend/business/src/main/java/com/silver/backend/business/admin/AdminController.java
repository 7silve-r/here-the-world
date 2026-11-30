package com.silver.backend.business.admin;

import com.silver.backend.business.HttpReplies;
import com.silver.backend.business.RequestContext;
import com.silver.backend.business.Views;
import com.silver.backend.business.dto.AdminUserStatusInput;
import com.silver.backend.business.system.Requests;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {
    @Autowired
    private AdminAccess access;
    @Autowired
    private Views views;
    @Autowired
    private AdminUserService users;
    @Autowired
    private Requests requests;

    @GetMapping("/me")
    public ResponseEntity<?> me(HttpServletRequest request) {
        var user = access.require(RequestContext.viewer(request));
        return HttpReplies.ok(request, views.me(user.getId()));
    }

    @GetMapping("/users")
    public ResponseEntity<?> users(
            @RequestParam(name = "q", required = false) String q,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "role", required = false) String role,
            @RequestParam(name = "cursor", required = false) String cursor,
            @RequestParam(name = "limit", required = false) Integer limit,
            HttpServletRequest request) {
        return HttpReplies.ok(request, users.list(RequestContext.viewer(request), q, status, role, cursor, limit));
    }

    @PatchMapping("/users/{userId}/status")
    public ResponseEntity<?> status(@PathVariable("userId") String id,
                                   @RequestBody Map<String, Object> body, HttpServletRequest request) {
        var input = requests.decode("AdminUserStatusInput", body, AdminUserStatusInput.class);
        return HttpReplies.ok(request, users.status(RequestContext.viewer(request), id, input,
                (String) request.getAttribute("requestId")));
    }
}
