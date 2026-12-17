package com.sieglings.service;

import com.google.cloud.firestore.DocumentSnapshot;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.TimeUnit;

@Service
public class SignupRosterService {
    public static final String DOCUMENT = "signupKnightRoster";
    public static final List<String> DEFAULT_IDS = List.of("glacia", "ser-airek", "pyla", "tweeg");
    public static final String UNAVAILABLE = "Signup choices could not be loaded. Try again in a moment.";
    public static final String INVALID_CHOICE = "Choose a SiegeKnight from the current signup lineup.";

    public record Choice(String id, String name, String element, String artUrl) {}

    private final CardDefinitionService cards;
    private final CardOverrideStorageService storage;
    private final String collection;
    private final boolean firestoreEnabled;
    private final boolean managedRuntime;

    public SignupRosterService(CardDefinitionService cards, CardOverrideStorageService storage,
            @Value("${app.card-editor.firestore-collection:appConfig}") String collection,
            @Value("${app.card-editor.firestore-enabled:true}") boolean firestoreEnabled,
            @Value("${K_SERVICE:}") String cloudRunService) {
        this.cards = cards;
        this.storage = storage;
        this.collection = collection;
        this.firestoreEnabled = firestoreEnabled;
        this.managedRuntime = !cloudRunService.isBlank();
    }

    public List<Choice> choices() {
        List<String> ids = readIds();
        LinkedHashMap<String, Choice> eligible = new LinkedHashMap<>();
        for (var trainer : cards.getTrainerOptions()) {
            String id = canonicalId(trainer.getId());
            if (id.isEmpty() || id.equals(AccountService.GUEST_KNIGHT_ID)) continue;
            eligible.putIfAbsent(id, new Choice(id, trainer.getName(),
                    trainer.getElement() == null ? "NEUTRAL" : trainer.getElement().name(), trainer.getCardArtUrl()));
        }
        return ids.stream().map(eligible::get).filter(java.util.Objects::nonNull).toList();
    }

    public String requireChoice(Object raw) {
        String id = canonicalId(raw);
        if (id.isEmpty() || id.equals(AccountService.GUEST_KNIGHT_ID)) throw new IllegalArgumentException(INVALID_CHOICE);
        if (choices().stream().noneMatch(choice -> choice.id().equals(id))) throw new IllegalArgumentException(INVALID_CHOICE);
        return id;
    }

    private List<String> readIds() {
        if (!firestoreEnabled) return DEFAULT_IDS;
        if (!storage.isFirestoreReady()) {
            // Local runtimes without Firestore credentials use the bundled lineup.
            // A configured production Firestore remains authoritative if its read fails.
            if (!managedRuntime) return DEFAULT_IDS;
            throw new IllegalStateException(UNAVAILABLE);
        }
        try {
            DocumentSnapshot snapshot = storage.requireFirestore().collection(collection).document(DOCUMENT)
                    .get().get(5, TimeUnit.SECONDS);
            return snapshot.exists() ? validatedIds(snapshot.get("ids")) : DEFAULT_IDS;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(UNAVAILABLE, ex);
        } catch (Exception ex) {
            throw new IllegalStateException(UNAVAILABLE, ex);
        }
    }

    static List<String> validatedIds(Object value) {
        if (!(value instanceof List<?> entries) || entries.isEmpty() || entries.size() > 4) {
            throw new IllegalArgumentException("Choose one to four starter SiegeKnights.");
        }
        List<String> ids = entries.stream().map(SignupRosterService::canonicalId).toList();
        if (ids.contains("") || ids.contains(AccountService.GUEST_KNIGHT_ID) || ids.stream().distinct().count() != ids.size()) {
            throw new IllegalArgumentException("Signup choices must be distinct valid IDs and cannot include Squire Bob.");
        }
        return ids;
    }

    static String canonicalId(Object value) {
        return value instanceof String raw ? raw.trim().toLowerCase(Locale.ROOT) : "";
    }
}
