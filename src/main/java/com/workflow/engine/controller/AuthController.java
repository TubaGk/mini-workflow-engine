package com.workflow.engine.controller;

import com.workflow.engine.dto.ErrorResponse;
import com.workflow.engine.dto.LoginRequest;
import com.workflow.engine.dto.LoginResponse;
import com.workflow.engine.model.AppUser;
import com.workflow.engine.repository.AppUserRepository;
import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Optional;

@Slf4j
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    @Autowired
    private AppUserRepository userRepository;

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest request) {
        log.info("[AUTH LOGIN INITIATED] Giriş isteği alındı -> Kullanıcı: {}", request.getUsername());

        Optional<AppUser> found = userRepository.findByUsername(request.getUsername());

        if (found.isEmpty() || !found.get().getPassword().equals(request.getPassword())) {
            log.warn("[AUTH LOGIN FAILED] Hatalı giriş denemesi -> Kullanıcı: {}", request.getUsername());
            return ResponseEntity.status(401)
                    .body(new ErrorResponse("INVALID_CREDENTIALS", "Kullanıcı adı veya şifre hatalı."));
        }

        AppUser user = found.get();
        log.info("[AUTH LOGIN SUCCESS] Giriş başarılı -> Kullanıcı: {}, Rol: {}, Departman: {}",
                user.getUsername(), user.getRole(), user.getDepartment());

        return ResponseEntity.ok(
                new LoginResponse(user.getUsername(), user.getEmail(), user.getRole(), user.getDepartment())
        );
    }
}