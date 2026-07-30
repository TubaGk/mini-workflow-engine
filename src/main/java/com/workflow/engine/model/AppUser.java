package com.workflow.engine.model;

import jakarta.persistence.*;
import lombok.Data;

import java.util.UUID;

// yalın demo amaçlı -- bilinçli olarak Spring Security / BCrypt / JWT kullanılmıyor

@Entity
@Table(name = "app_users")
@Data
public class AppUser {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true)
    private String username;

    @Column(nullable = false)
    private String password;

    private String email;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role;


    @Enumerated(EnumType.STRING)
    private Department department;
}
