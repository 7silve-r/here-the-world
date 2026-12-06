package com.silver.backend.business.game;

import com.silver.backend.business.HttpReplies;
import com.silver.backend.business.RequestContext;
import com.silver.backend.business.system.RequestControl;
import com.silver.backend.business.system.Requests;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/games/gomoku")
public class GomokuController {
    @Autowired private GomokuService service;
    @Autowired private Requests requests;
    @Autowired private RequestControl control;

    @GetMapping("/rooms/current")
    public ResponseEntity<?> current(HttpServletRequest req) {
        return HttpReplies.ok(req, service.current(RequestContext.viewer(req)));
    }

    @PostMapping("/quick")
    public ResponseEntity<?> quick(HttpServletRequest req) {
        limit(req, "room", 30);
        return HttpReplies.ok(req, service.quick(RequestContext.viewer(req)));
    }

    @PostMapping("/rooms")
    public ResponseEntity<?> invite(HttpServletRequest req) {
        limit(req, "room", 30);
        return HttpReplies.ok(req, service.invite(RequestContext.viewer(req)));
    }

    @PostMapping("/join")
    public ResponseEntity<?> join(@RequestBody Map<String, Object> body, HttpServletRequest req) {
        limit(req, "room", 30);
        var input = requests.decode("GomokuJoinInput", body, GomokuView.Join.class);
        return HttpReplies.ok(req, service.join(RequestContext.viewer(req), input.code()));
    }

    @GetMapping("/rooms/{roomId}")
    public ResponseEntity<?> get(@PathVariable String roomId, HttpServletRequest req) {
        return HttpReplies.ok(req, service.get(RequestContext.viewer(req), roomId));
    }

    @PostMapping("/rooms/{roomId}/moves")
    public ResponseEntity<?> move(
            @PathVariable String roomId,
            @RequestBody Map<String, Object> body,
            HttpServletRequest req) {
        limit(req, "move", 120);
        var input = requests.decode("GomokuMoveInput", body, GomokuView.Place.class);
        return HttpReplies.ok(req, service.place(RequestContext.viewer(req), roomId, input));
    }

    @PostMapping("/rooms/{roomId}/leave")
    public ResponseEntity<?> leave(@PathVariable String roomId, HttpServletRequest req) {
        limit(req, "room", 30);
        return HttpReplies.ok(req, service.leave(RequestContext.viewer(req), roomId));
    }

    @PostMapping("/rooms/{roomId}/connection")
    public ResponseEntity<?> connection(@PathVariable String roomId, HttpServletRequest req) {
        limit(req, "connection", 30);
        return HttpReplies.ok(req, service.connection(RequestContext.viewer(req), roomId));
    }

    private void limit(HttpServletRequest req, String scope, int maximum) {
        control.limit("gomoku-" + scope, RequestContext.viewer(req).requiredUser(), maximum, 60);
    }
}
