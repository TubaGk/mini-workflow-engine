package com.workflow.engine.config;

import com.workflow.engine.model.AppUser;
import com.workflow.engine.model.Department;
import com.workflow.engine.model.Role;
import com.workflow.engine.repository.AppUserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

@Component
public class DataSeeder implements CommandLineRunner {

    private static final String DEFAULT_PASSWORD = "123456";

    @Autowired
    private AppUserRepository userRepository;

    @Override
    public void run(String... args) {
        if (userRepository.count() > 0) {
            return;
        }

        seed("emp_a", "emp_a@32bit.com", Role.EMPLOYEE, Department.A);
        seed("mgr_a", "mgr_a@32bit.com", Role.MANAGER, Department.A);
        seed("emp_b", "emp_b@32bit.com", Role.EMPLOYEE, Department.B);
        seed("mgr_b", "mgr_b@32bit.com", Role.MANAGER, Department.B);
        seed("emp_c", "emp_c@32bit.com", Role.EMPLOYEE, Department.C);
        seed("mgr_c", "mgr_c@32bit.com", Role.MANAGER, Department.C);
        seed("hr1", "hr1@32bit.com", Role.HR, null);
        seed("hr2", "hr2@32bit.com", Role.HR, null);
        seed("cfo1", "cfo1@32bit.com", Role.CFO, null);
        seed("admin1", "admin1@32bit.com", Role.ADMIN, null);

        System.out.println("[DataSeeder] 10 test kullanıcısı oluşturuldu (şifre hepsinde: " + DEFAULT_PASSWORD + ")");
    }

    private void seed(String username, String email, Role role, Department department) {
        AppUser user = new AppUser();
        user.setUsername(username);
        user.setPassword(DEFAULT_PASSWORD);
        user.setEmail(email);
        user.setRole(role);
        user.setDepartment(department);
        userRepository.save(user);
    }
}
