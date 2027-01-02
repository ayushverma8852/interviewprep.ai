
package com.interviewprep.config;

import io.netty.channel.ChannelOption;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.netty.http.client.HttpClient;

import java.time.Duration;

@Configuration
public class WebClientConfig {

    @Value("${app.ai-service.url:http://localhost:8000}")
    private String aiServiceUrl;

    @Value("${app.ai-service.connect-timeout-ms:5000}")
    private int connectTimeoutMs;

    @Value("${app.ai-service.read-timeout-ms:60000}")
    private long readTimeoutMs;

    @Value("${AI_SERVICE_SECRET:}")
    private String aiServiceSecret;

    @Bean
    public WebClient aiServiceWebClient() {

        String secret = aiServiceSecret == null
            ? ""
            : aiServiceSecret.trim();

        if (secret.length() < 32) {
            throw new IllegalStateException(
                "AI_SERVICE_SECRET must contain at least 32 characters."
            );
        }

        String baseUrl = aiServiceUrl.trim();

        if (!baseUrl.startsWith("http://")
                && !baseUrl.startsWith("https://")) {
            baseUrl = "https://" + baseUrl;
        }

        HttpClient httpClient = HttpClient.create()
            .option(
                ChannelOption.CONNECT_TIMEOUT_MILLIS,
                connectTimeoutMs
            )
            .responseTimeout(
                Duration.ofMillis(readTimeoutMs)
            );

        return WebClient.builder()
            .baseUrl(baseUrl)
            .clientConnector(
                new ReactorClientHttpConnector(httpClient)
            )
            .defaultHeader(
                HttpHeaders.CONTENT_TYPE,
                MediaType.APPLICATION_JSON_VALUE
            )
            .defaultHeader(
                HttpHeaders.ACCEPT,
                MediaType.APPLICATION_JSON_VALUE
            )
            .defaultHeader(
                "X-Internal-Service-Key",
                secret
            )
            .build();
    }
}
