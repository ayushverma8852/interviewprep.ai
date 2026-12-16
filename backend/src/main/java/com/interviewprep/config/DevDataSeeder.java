package com.interviewprep.config;

import com.interviewprep.entity.User;
import com.interviewprep.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration
@Profile("dev")
public class DevDataSeeder {

    private static final Logger logger = LoggerFactory.getLogger(DevDataSeeder.class);

    @Bean
    public CommandLineRunner seedDevDemoUser(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        return args -> {
            if (!Boolean.TRUE.equals(userRepository.existsByEmail("demo@interviewprep.ai"))
                && !Boolean.TRUE.equals(userRepository.existsByUsername("demouser"))) {
                User demoUser = new User(
                    "demouser",
                    "demo@interviewprep.ai",
                    passwordEncoder.encode("DemoPass123!"),
                    "Alex Morgan"
                );
                demoUser.setTargetRole("Full Stack & Software Developer");
                demoUser.setExperienceLevel("Entry Level (0-1 yrs)");
                userRepository.save(demoUser);
                logger.info("Seeded dev demo user (demo@interviewprep.ai) in H2 database.");
            }
        };
    }
}
