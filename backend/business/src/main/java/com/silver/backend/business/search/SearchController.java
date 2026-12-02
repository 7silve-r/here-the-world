package com.silver.backend.business.search;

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
@RequestMapping("/api/v1")
public class SearchController {
    @Autowired private SearchService service;

    @GetMapping("/works")
    public ResponseEntity<?> search(@RequestParam(required = false) String q,
            @RequestParam(required = false) String kind, @RequestParam(required = false) String cursor,
            @RequestParam(required = false) Integer limit, HttpServletRequest req) {
        return HttpReplies.ok(req, service.search(RequestContext.viewer(req), q, kind, cursor, limit));
    }
}
