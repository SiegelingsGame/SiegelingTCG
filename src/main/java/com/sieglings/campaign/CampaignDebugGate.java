package com.sieglings.campaign;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Password lock for the campaign's debug grants (playtesting shortcuts such as "give me the Sigils").
 *
 * <p>The password is checked on the server against a bcrypt hash, so it is never in the page's scripts.
 * Unlike the card dashboard gate, an empty hash means the debug mode is <em>off</em>, not open.
 * Wrong guesses are throttled per instance so the endpoint can't be hammered.
 */
@Component
public class CampaignDebugGate {

    static final int MAX_FAILURES_PER_WINDOW = 5;
    static final long WINDOW_MILLIS = 60_000L;

    private final PasswordEncoder encoder = new BCryptPasswordEncoder();
    private final String hash;
    private long windowStart;
    private int failures;

    public CampaignDebugGate(@Value("${app.campaign.debug-hash:}") String hash) {
        this.hash = hash == null ? "" : hash.trim();
    }

    public boolean isEnabled() {
        return !hash.isEmpty();
    }

    /** Throws when the debug mode is off, the password is wrong, or there have been too many wrong tries. */
    public synchronized void check(String password) {
        if (!isEnabled()) throw new IllegalStateException("Debug mode is off.");
        long now = System.currentTimeMillis();
        if (now - windowStart > WINDOW_MILLIS) {
            windowStart = now;
            failures = 0;
        }
        if (failures >= MAX_FAILURES_PER_WINDOW) {
            throw new IllegalStateException("Too many wrong passwords. Try again in a minute.");
        }
        if (password == null || password.isEmpty() || !encoder.matches(password, hash)) {
            failures++;
            throw new IllegalArgumentException("Wrong debug password.");
        }
    }
}
