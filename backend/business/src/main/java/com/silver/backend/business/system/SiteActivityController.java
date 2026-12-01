package com.silver.backend.business.system;

import com.silver.backend.business.HttpReplies;
import com.silver.backend.business.auth.AuthController;
import com.silver.backend.business.dto.VisitAccepted;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/system")
public class SiteActivityController {
    @Autowired
    private SiteActivityService service;
    @Value("${htw.secure-cookies:true}")
    private boolean secure;

    @PostMapping("/visits")
    public ResponseEntity<?> visit(HttpServletRequest req, HttpServletResponse res) {
        var receipt = service.visit(AuthController.getCookie(req, "htw_visitor"));
        res.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from("htw_visitor", receipt.cookie())
                .httpOnly(true).secure(secure).sameSite("Lax").path("/api/v1/system/visits")
                .maxAge(30L * 86_400).build().toString());
        return HttpReplies.ok(req, new VisitAccepted(receipt.date()));
    }

    @GetMapping("/activity")
    public ResponseEntity<?> activity(HttpServletRequest req) {
        return HttpReplies.ok(req, service.activity());
    }
}
