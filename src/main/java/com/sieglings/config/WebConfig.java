package com.sieglings.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final List<String> allowedOriginPatterns;

    public WebConfig(@Value("${app.cors.allowed-origin-patterns:http://localhost:*,http://127.0.0.1:*}") String allowedOriginPatterns) {
        this.allowedOriginPatterns = Arrays.stream(allowedOriginPatterns.split(","))
                .map(String::trim)
                .filter(pattern -> !pattern.isEmpty())
                .toList();
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOriginPatterns(allowedOriginPatterns.toArray(String[]::new))
                // Art-tag saves use PUT. Hosting's proxy can make even the
                // dashboard's same-origin browser request pass through CORS.
                .allowedMethods("GET", "POST", "PUT", "OPTIONS")
                .allowedHeaders("*")
                // Allow the session cookie to ride cross-origin dev requests. Safe
                // with the explicitly configured allowed origin patterns.
                .allowCredentials(true)
                .maxAge(3600);
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        // The creature art moved out of the Swarm folder. Live card overrides and cached pages can still
        // hold the old address (on Hosting, a redirect in firebase.json covers it).
        registry.addResourceHandler("/swarm/art/**").addResourceLocations("classpath:/static/img/siegelings/");
        Path uploadedCardArtDir = Path.of("src", "main", "resources", "static", "assets", "cards")
                .toAbsolutePath()
                .normalize();
        registry.addResourceHandler("/assets/cards/**")
                .addResourceLocations(
                        "classpath:/static/assets/cards/",
                        "file:" + uploadedCardArtDir + "/"
                );
        Path uploadedLoadingArtDir = Path.of("src", "main", "resources", "static", "img", "art", "loading")
                .toAbsolutePath()
                .normalize();
        registry.addResourceHandler("/img/art/loading/**")
                .addResourceLocations(
                        "classpath:/static/img/art/loading/",
                        "file:" + uploadedLoadingArtDir + "/"
                );
    }

    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        registry.addRedirectViewController("/", "/landing");
        registry.addViewController("/landing").setViewName("forward:/index.html");

        // ---- The art-first hub owns the primary routes. It reads the path to
        // pick its screen, so one page answers all of them.
        registry.addViewController("/home").setViewName("forward:/home-next.html");
        registry.addViewController("/cards").setViewName("forward:/home-next.html");
        registry.addViewController("/decks").setViewName("forward:/home-next.html");
        registry.addViewController("/deck-builder").setViewName("forward:/home-next.html");
        registry.addViewController("/shop").setViewName("forward:/home-next.html");
        registry.addViewController("/shop/cardpack").setViewName("forward:/home-next.html");
        registry.addViewController("/profile").setViewName("forward:/home-next.html");
        registry.addViewController("/profile/**").setViewName("forward:/home-next.html");
        registry.addViewController("/achievements").setViewName("forward:/home-next.html");
        registry.addViewController("/achievements/**").setViewName("forward:/home-next.html");
        registry.addViewController("/social").setViewName("forward:/home-next.html");
        registry.addViewController("/settings").setViewName("forward:/home-next.html");
        registry.addViewController("/help").setViewName("forward:/home-next.html");
        registry.addViewController("/next").setViewName("forward:/home-next.html");
        // Sign-in is a screen in the new design now. It used to forward to the
        // old hub, so the one control a signed-out player is most likely to
        // press took them straight out of the redesign.
        registry.addViewController("/login").setViewName("forward:/home-next.html");
        // Same reason: the new Social screen is the lobby list.
        registry.addViewController("/lobbies").setViewName("forward:/home-next.html");
        // Events (Daily Battle, Weekly Challenge) and the Tournaments hall are hub screens too.
        registry.addViewController("/events").setViewName("forward:/home-next.html");
        registry.addViewController("/tournaments").setViewName("forward:/home-next.html");
        // A table's waiting room: /room hosts a new table, /room/CODE is one table.
        registry.addViewController("/room").setViewName("forward:/home-next.html");
        registry.addViewController("/room/{code}").setViewName("forward:/home-next.html");
        // The full art gallery: the cinematic scenes plus the loading-art library.
        registry.addViewController("/gallery").setViewName("forward:/home-next.html");

        // ---- Legacy hub: every route the old home.html owned, under /legacy/*.
        // home.js reads the prefix and keeps its own links inside it, so a player
        // who opens the legacy hub stays there instead of being bounced mid-session.
        registry.addViewController("/legacy").setViewName("forward:/home.html");
        registry.addViewController("/legacy/home").setViewName("forward:/home.html");
        registry.addViewController("/legacy/cards").setViewName("forward:/home.html");
        registry.addViewController("/legacy/decks").setViewName("forward:/home.html");
        registry.addViewController("/legacy/deck-builder").setViewName("forward:/home.html");
        registry.addViewController("/legacy/social").setViewName("forward:/home.html");
        registry.addViewController("/legacy/social/**").setViewName("forward:/home.html");
        registry.addViewController("/legacy/lobbies").setViewName("forward:/home.html");
        registry.addViewController("/legacy/profile").setViewName("forward:/home.html");
        registry.addViewController("/legacy/profile/**").setViewName("forward:/home.html");
        registry.addViewController("/legacy/achievements").setViewName("forward:/home.html");
        registry.addViewController("/legacy/achievements/**").setViewName("forward:/home.html");
        registry.addViewController("/legacy/shop").setViewName("forward:/home.html");
        registry.addViewController("/legacy/shop/cardpack").setViewName("forward:/home.html");
        registry.addViewController("/legacy/help").setViewName("forward:/help.html");
        registry.addViewController("/legacy/login").setViewName("forward:/home.html");

        // ---- Still the legacy hub's job: the live room screen. It is a running
        // multiplayer table, not a layout, and the new design does not host one
        // yet - but nothing in the new design links here, so a player only
        // reaches it from a room invite.
        registry.addViewController("/social/lobby/**").setViewName("forward:/home.html");

        // ---- Gameplay is unchanged.
        registry.addViewController("/play").setViewName("forward:/play.html");
        // Same page, but the hub's Battle button lands here so the player skips
        // the welcome/mode screen and arrives on the loadout itself. game.js
        // reads the path; /play keeps its existing welcome behaviour.
        registry.addViewController("/battle").setViewName("forward:/play.html");
        registry.addViewController("/siege").setViewName("forward:/adventure.html");
        registry.addViewController("/gauntlet").setViewName("forward:/gauntlet.html");
        registry.addViewController("/campaign").setViewName("forward:/campaign.html");
        registry.addViewController("/keep").setViewName("forward:/keep.html");
        registry.addViewController("/chronicles").setViewName("forward:/chronicles.html");
        registry.addViewController("/dominion").setViewName("forward:/dominion.html");
        // Swarm: the 3D survival test mode, a prebuilt bundle under static/swarm/.
        registry.addViewController("/swarm").setViewName("forward:/swarm/index.html");
        registry.addViewController("/swarm/").setViewName("forward:/swarm/index.html");

        registry.addRedirectViewController("/card_dashboard", "/card-dashboard.html");
        registry.addRedirectViewController("/card-dashboard", "/card-dashboard.html");
    }
}
