package com.silver.backend.business.admin;

import com.silver.backend.business.HttpReplies;
import com.silver.backend.business.RequestContext;
import com.silver.backend.business.Views;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {
    @Autowired
    private AdminAccess access;
    @Autowired
    private Views views;

    @GetMapping("/me")
    public ResponseEntity<?> me(HttpServletRequest request) {
        var user = access.require(RequestContext.viewer(request));
        return HttpReplies.ok(request, views.me(user.getId()));
    }
}
