package com.sieglings.service;

import com.google.api.core.ApiFutures;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.sieglings.model.TrainerCard;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SignupRosterServiceTest {
    @Test
    void defaultsOnlyWhenNoDocumentAndHonorsPublishedOrder() {
        CardDefinitionService catalog = mock(CardDefinitionService.class);
        when(catalog.getTrainerOptions()).thenReturn(TrainerCatalogService.defaultDefinitions().stream()
                .map(t -> new TrainerCard(t.id(), t.name(), t.element(), t.rarity(), null, null, false)).toList());
        CardOverrideStorageService storage = mock(CardOverrideStorageService.class);
        Firestore firestore = mock(Firestore.class);
        CollectionReference collection = mock(CollectionReference.class);
        DocumentReference document = mock(DocumentReference.class);
        DocumentSnapshot snapshot = mock(DocumentSnapshot.class);
        when(storage.isFirestoreReady()).thenReturn(true);
        when(storage.requireFirestore()).thenReturn(firestore);
        when(firestore.collection("appConfig")).thenReturn(collection);
        when(collection.document("signupKnightRoster")).thenReturn(document);
        when(document.get()).thenReturn(ApiFutures.immediateFuture(snapshot));
        SignupRosterService service = new SignupRosterService(catalog, storage, "appConfig", true, "cloud-run");
        assertEquals(SignupRosterService.DEFAULT_IDS, service.choices().stream().map(SignupRosterService.Choice::id).toList());
        when(snapshot.exists()).thenReturn(true);
        when(snapshot.get("ids")).thenReturn(List.of("TWEEG", "pyla"));
        assertEquals(List.of("tweeg", "pyla"), service.choices().stream().map(SignupRosterService.Choice::id).toList());
        assertEquals("tweeg", service.requireChoice(" Tweeg "));
        assertThrows(IllegalArgumentException.class, () -> service.requireChoice("glacia"));
        assertThrows(IllegalArgumentException.class, () -> service.requireChoice("squire-bob"));
        when(snapshot.get("ids")).thenReturn(List.of());
        assertThrows(IllegalStateException.class, service::choices);
    }

    @Test
    void malformedRostersNeverSilentlyReinstateDefaults() {
        for (Object value : List.of(List.of(), List.of("pyla", "PYLA"), List.of("squire-bob"),
                List.of("a", "b", "c", "d", "e"), List.of(42), "pyla")) {
            assertThrows(IllegalArgumentException.class, () -> SignupRosterService.validatedIds(value));
        }
    }
}
