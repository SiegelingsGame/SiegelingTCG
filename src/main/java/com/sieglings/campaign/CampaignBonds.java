package com.sieglings.campaign;

import com.sieglings.model.enums.Element;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

/**
 * Bonding after a campaign battle. Every Siegeling has a fixed {@link Nature}; each answer is an {@link Approach}, and the
 * nature decides how it lands. Nothing is rolled, so a player who reads the tell (or remembers the nature) can get it right,
 * and a wrong read costs something.
 */
public final class CampaignBonds {

    private CampaignBonds() {}

    /** What an answer amounts to, whatever its wording. The client draws one stage prop for each. */
    public enum Approach { COMFORT, GUARD, PLAY, SPAR, TALK }

    public enum Reaction {
        LOVED(3), LIKED(2), UNMOVED(0), DISLIKED(-1);

        final int points;

        Reaction(int points) { this.points = points; }
    }

    public enum Nature {
        BOLD("Bold", Approach.SPAR, Approach.PLAY, Approach.COMFORT,
                "{name} can't stand still. It keeps bouncing on the spot.",
                "Loves a challenge and enjoys a game. Hates being fussed over."),
        GENTLE("Gentle", Approach.COMFORT, Approach.TALK, Approach.SPAR,
                "{name} leans in close and lets out a small sigh.",
                "Loves warmth and care, and likes a quiet talk. Hates roughhousing."),
        PLAYFUL("Playful", Approach.PLAY, Approach.COMFORT, Approach.GUARD,
                "{name} tugs at your sleeve, then darts off and looks back.",
                "Loves a game and a good snack. Hates standing around on duty."),
        STEADFAST("Steadfast", Approach.GUARD, Approach.SPAR, Approach.PLAY,
                "{name} stands square, eyes on the way you came.",
                "Loves standing guard beside you and respects hard training. Hates silliness."),
        THOUGHTFUL("Thoughtful", Approach.TALK, Approach.GUARD, Approach.SPAR,
                "{name} tilts its head, as if it has a question for you.",
                "Loves being listened to and likes quiet company on watch. Hates a scuffle.");

        final String label;
        final Approach loves;
        final Approach likes;
        final Approach dislikes;
        final String tell;
        final String summary;

        Nature(String label, Approach loves, Approach likes, Approach dislikes, String tell, String summary) {
            this.label = label;
            this.loves = loves;
            this.likes = likes;
            this.dislikes = dislikes;
            this.tell = tell;
            this.summary = summary;
        }

        Reaction to(Approach approach) {
            return approach == loves ? Reaction.LOVED : approach == likes ? Reaction.LIKED
                    : approach == dislikes ? Reaction.DISLIKED : Reaction.UNMOVED;
        }
    }

    public record Option(Approach approach, String label) {}

    enum When { RECRUIT, LOSS, WIN, SIEGE, ARENA }

    public record Prompt(String id, List<When> when, String text, List<Option> options) {}

    /**
     * Three answers each. Every prompt must give every nature at least one answer that works and one that does not
     * (CampaignBondsTest), so no set of three may be the three approaches a nature has no time for.
     */
    static final List<Prompt> PROMPTS = List.of(
            new Prompt("first-night", List.of(When.RECRUIT), "It is {name}'s first night with your warband.", List.of(
                    new Option(Approach.COMFORT, "Give it the warm spot by the fire."),
                    new Option(Approach.GUARD, "Show it where you stand watch."),
                    new Option(Approach.PLAY, "Make up a game with a pinecone."))),
            new Prompt("sizing-up", List.of(When.RECRUIT), "{name} has joined you, but it is still sizing you up.", List.of(
                    new Option(Approach.SPAR, "“Go on. Show me your best shot.”"),
                    new Option(Approach.PLAY, "Pull a silly face."),
                    new Option(Approach.TALK, "Ask where it comes from."))),
            new Prompt("slow-to-rise", List.of(When.LOSS), "That one hurt. {name} is slow to get up.", List.of(
                    new Option(Approach.COMFORT, "Clean its scrapes and let it rest."),
                    new Option(Approach.SPAR, "“Up. We drill it until it clicks.”"),
                    new Option(Approach.GUARD, "Stand guard over it until it is ready."))),
            new Prompt("nobody-speaks", List.of(When.LOSS), "Nobody has made a sound since the fight.", List.of(
                    new Option(Approach.TALK, "Talk through what went wrong."),
                    new Option(Approach.PLAY, "Flop over and act out the defeat."),
                    new Option(Approach.GUARD, "Walk at the back and watch its tail."))),
            new Prompt("still-buzzing", List.of(When.WIN), "You won, and {name} is still worked up from the fight.", List.of(
                    new Option(Approach.SPAR, "Run that last move again, harder."),
                    new Option(Approach.COMFORT, "Sit it down and share some food."),
                    new Option(Approach.TALK, "Ask how the fight felt."))),
            new Prompt("quiet-night", List.of(When.SIEGE), "A quiet night on the trail. How do you spend it?", List.of(
                    new Option(Approach.COMFORT, "Share a meal by the fire."),
                    new Option(Approach.GUARD, "Take first watch together."),
                    new Option(Approach.PLAY, "Chase fireflies."))),
            new Prompt("stream", List.of(When.SIEGE), "You stop to rest beside the trail.", List.of(
                    new Option(Approach.SPAR, "Challenge it to a practice bout."),
                    new Option(Approach.PLAY, "Start a game of hide and seek."),
                    new Option(Approach.TALK, "Tell stories under the stars."))),
            new Prompt("empty-arena", List.of(When.ARENA), "The crowd has gone home. You and {name} have the Arena to yourselves.", List.of(
                    new Option(Approach.SPAR, "One more round, just you two."),
                    new Option(Approach.COMFORT, "Share what the food stalls left."),
                    new Option(Approach.GUARD, "Walk the walls and check the gate."))),
            new Prompt("banners", List.of(When.ARENA), "The banners come down and the noise fades.", List.of(
                    new Option(Approach.PLAY, "Race it through the falling banners."),
                    new Option(Approach.TALK, "Ask what it saw out there."),
                    new Option(Approach.GUARD, "Stay at its side as the crowd leaves."))));

    /** Points at which each heart fills. */
    static final int[] HEARTS = {3, 7, 12, 18, 25};
    /** Hearts that each add 1 to the Siegeling's Health in campaign battles. */
    private static final List<Integer> HEALTH_HEARTS = List.of(1, 3, 5);

    private static final Map<Element, Nature[]> BY_ELEMENT = Map.ofEntries(
            Map.entry(Element.FIRE, new Nature[] {Nature.BOLD, Nature.PLAYFUL}),
            Map.entry(Element.ELECTRIC, new Nature[] {Nature.PLAYFUL, Nature.BOLD}),
            Map.entry(Element.WIND, new Nature[] {Nature.PLAYFUL, Nature.THOUGHTFUL}),
            Map.entry(Element.WATER, new Nature[] {Nature.GENTLE, Nature.PLAYFUL}),
            Map.entry(Element.LIGHT, new Nature[] {Nature.GENTLE, Nature.STEADFAST}),
            Map.entry(Element.ICE, new Nature[] {Nature.THOUGHTFUL, Nature.GENTLE}),
            Map.entry(Element.PSYCHIC, new Nature[] {Nature.THOUGHTFUL, Nature.GENTLE}),
            Map.entry(Element.EARTH, new Nature[] {Nature.STEADFAST, Nature.GENTLE}),
            Map.entry(Element.METAL, new Nature[] {Nature.STEADFAST, Nature.BOLD}),
            Map.entry(Element.SHADOW, new Nature[] {Nature.THOUGHTFUL, Nature.BOLD}),
            Map.entry(Element.POISON, new Nature[] {Nature.BOLD, Nature.PLAYFUL}),
            Map.entry(Element.UNDEAD, new Nature[] {Nature.STEADFAST, Nature.THOUGHTFUL}));

    /** Never saved: it has to stay the same for a card id forever, or a player's knowledge of it goes stale. */
    static Nature natureOf(String cardId, Element element) {
        Nature[] pool = element == null ? Nature.values() : BY_ELEMENT.getOrDefault(element, Nature.values());
        return pool[Math.floorMod(cardId.hashCode(), pool.length)];
    }

    static Prompt prompt(String id) {
        return PROMPTS.stream().filter(p -> p.id().equals(id)).findFirst().orElse(null);
    }

    static Prompt pick(When mode, boolean recruit, boolean won, boolean lost, String lastId, Random rng) {
        List<Prompt> pool = new ArrayList<>();
        for (Prompt p : PROMPTS) {
            boolean fits = recruit ? p.when().contains(When.RECRUIT) : lost ? p.when().contains(When.LOSS)
                    : p.when().contains(mode) || (won && p.when().contains(When.WIN));
            if (fits && !p.id().equals(lastId)) pool.add(p);
        }
        return pool.get(rng.nextInt(pool.size()));
    }

    static int hearts(int points) {
        int hearts = 0;
        while (hearts < HEARTS.length && points >= HEARTS[hearts]) hearts++;
        return hearts;
    }

    /** A bad answer can cost progress toward the next heart, but never a heart already earned. */
    static int apply(int points, Reaction reaction) {
        int hearts = hearts(points);
        int floor = hearts == 0 ? 0 : HEARTS[hearts - 1];
        return Math.max(floor, Math.min(HEARTS[HEARTS.length - 1], points + reaction.points));
    }

    static int healthBonus(int points) {
        int hearts = hearts(points);
        return (int) HEALTH_HEARTS.stream().filter(h -> hearts >= h).count();
    }

    static Map<String, Object> view(int points) {
        int hearts = hearts(points);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("points", points);
        m.put("hearts", hearts);
        m.put("maxHearts", HEARTS.length);
        int from = hearts == 0 ? 0 : HEARTS[hearts - 1];
        m.put("progress", hearts == HEARTS.length ? 0 : (points - from) / (double) (HEARTS[hearts] - from));
        m.put("toNext", hearts == HEARTS.length ? 0 : HEARTS[hearts] - points);
        m.put("health", healthBonus(points));
        HEALTH_HEARTS.stream().filter(h -> h > hearts).findFirst().ifPresent(h -> m.put("nextHealthHeart", h));
        return m;
    }

    static Map<String, Object> natureView(Nature nature) {
        return Map.of("id", nature.name(), "label", nature.label, "summary", nature.summary);
    }

    /** Why it reacted that way: what the choice meant to this nature. */
    static String reactionText(Nature nature, Approach approach) {
        return switch (nature) {
            case BOLD -> switch (approach) {
                case SPAR -> "{name} lights up and charges in. You treated it like a rival worth beating.";
                case PLAY -> "{name} turns the game into a contest and wins it, twice. Good fun.";
                case COMFORT -> "{name} wriggles free and stalks off. It wanted action, and you treated it like something fragile.";
                case GUARD -> "{name} keeps you company, but nothing happens, and it is bored long before you are.";
                case TALK -> "{name} hears you out, one foot tapping. Words are not really its thing.";
            };
            case GENTLE -> switch (approach) {
                case COMFORT -> "{name} curls up against you and closes its eyes. It feels safe with you.";
                case TALK -> "{name} listens to every word and shuffles a little closer.";
                case SPAR -> "{name} flinches and backs away. It needed kindness, and you raised your fists.";
                case GUARD -> "{name} stays for a while, then drifts off to sleep. It hardly noticed you were on guard.";
                case PLAY -> "{name} smiles and watches you play, but does not join in.";
            };
            case PLAYFUL -> switch (approach) {
                case PLAY -> "{name} shrieks with joy and will not let you stop. You are its favorite person today.";
                case COMFORT -> "{name} eats its share, then yours, and flops over, happy.";
                case GUARD -> "{name} fidgets, sulks and wanders off. Standing still felt like a punishment.";
                case SPAR -> "{name} dodges about, giggling. It never noticed it was meant to be training.";
                case TALK -> "{name} listens for about a minute, then starts chasing its own shadow.";
            };
            case STEADFAST -> switch (approach) {
                case GUARD -> "{name} plants itself at your side and does not move. You trusted it with something that matters.";
                case SPAR -> "{name} gives a firm nod and takes its stance. It respects the work.";
                case PLAY -> "{name} stares at you, then turns its back. It thinks you are not taking this seriously.";
                case COMFORT -> "{name} accepts politely, its eyes still on the way in.";
                case TALK -> "{name} grunts now and then. It is listening, but it has little to say.";
            };
            case THOUGHTFUL -> switch (approach) {
                case TALK -> "{name} settles in and answers in its own way. Nobody had thought to ask it before.";
                case GUARD -> "{name} sits beside you in the quiet, and the silence feels easy.";
                case SPAR -> "{name} steps back, hurt. It wanted to understand you, and you wanted a scuffle.";
                case COMFORT -> "{name} thanks you with a small nod, its mind somewhere else.";
                case PLAY -> "{name} studies the rules of your game with great care, and does not play.";
            };
        };
    }

    static String headline(Reaction reaction) {
        return switch (reaction) {
            case LOVED -> "{name} loved that!";
            case LIKED -> "{name} liked that.";
            case UNMOVED -> "{name} wasn't moved.";
            case DISLIKED -> "{name} didn't like that.";
        };
    }
}
