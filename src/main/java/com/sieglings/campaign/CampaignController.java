package com.sieglings.campaign;

import com.sieglings.controller.GameController;
import com.sieglings.persistence.entity.AccountUser;
import com.sieglings.service.AccountService;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

@RestController
public class CampaignController {

    private static final Logger log = LoggerFactory.getLogger(CampaignController.class);

    @Autowired private CampaignService campaign;
    @Autowired private AccountService accountService;
    @Autowired private GameController gameController;
    @Autowired private CampaignDebugGate debugGate;

    @PostConstruct
    void shareCardJson() {
        campaign.useClientCardJson(gameController::clientCardJson);
        campaign.useClientTrainerJson(gameController::clientTrainerJson);
    }

    @GetMapping("/api/campaign/options")
    public Map<String, Object> options(@RequestHeader(value = "Authorization", required = false) String auth) {
        return handle(() -> {
            AccountUser user = findUser(auth);
            Map<String, Object> out = new LinkedHashMap<>(campaign.options(user));
            campaign.latestRunToken(user).ifPresent(token -> out.put("accountRunToken", token));
            return out;
        });
    }

    @PostMapping("/api/campaign/start")
    public Map<String, Object> start(@RequestHeader(value = "Authorization", required = false) String auth,
                                     @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.start(findUser(auth),
                str(req, "starterId"), str(req, "playerName"))));
    }

    @GetMapping("/api/campaign/run")
    public Map<String, Object> run(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.runView(campaign.view(token)));
    }

    @PostMapping("/api/campaign/enter-land")
    public Map<String, Object> enterLand(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                         @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.enterLand(token, str(req, "landId"))));
    }

    @PostMapping("/api/campaign/preset")
    public Map<String, Object> preset(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                      @RequestBody Map<String, Object> req) {
        return handle(() -> {
            @SuppressWarnings("unchecked")
            List<String> ids = req == null || !(req.get("cardIds") instanceof List<?> list)
                    ? List.of()
                    : list.stream().map(String::valueOf).toList();
            Map<String, Integer> cells = new LinkedHashMap<>();
            if (req != null && req.get("cells") instanceof Map<?, ?> raw) {
                raw.forEach((k, v) -> {
                    if (k != null && v instanceof Number n) cells.put(String.valueOf(k), n.intValue());
                });
            }
            boolean cosmosisFight = req != null && Boolean.TRUE.equals(req.get("cosmosisFight"));
            return campaign.runView(campaign.setPreset(token, ids, cells, cosmosisFight));
        });
    }

    @PostMapping("/api/campaign/equip")
    public Map<String, Object> equip(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                     @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.equip(token, str(req, "cardId"), str(req, "itemId"))));
    }

    /** Trades a level 10 Siegeling's levels for its next form, for good. */
    @PostMapping("/api/campaign/evolve")
    public Map<String, Object> evolve(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                      @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.evolve(token, str(req, "cardId"),
                Boolean.TRUE.equals(req.get("release")))));
    }

    /** The bonding moment of the battle that just ended; empty when there is none. */
    @GetMapping("/api/campaign/bond")
    public Map<String, Object> bond(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.bondOffer(token));
    }

    @PostMapping("/api/campaign/bond")
    public Map<String, Object> answerBond(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                          @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.answerBond(token, str(req, "choice")));
    }

    @PostMapping("/api/campaign/area")
    public Map<String, Object> area(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                    @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.setArea(token, str(req, "area"))));
    }

    @PostMapping("/api/campaign/city-knight")
    public Map<String, Object> cityKnight(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                          @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.meetCityKnight(token, str(req, "knightId"))));
    }

    @PostMapping("/api/campaign/room")
    public Map<String, Object> room(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                    @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.visitRoom(token, str(req, "roomId"))));
    }

    @PostMapping("/api/campaign/strategy/learn")
    public Map<String, Object> learnStrategy(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                             @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.learnStrategy(token, str(req, "cardId"))));
    }

    @PostMapping("/api/campaign/room/recruit")
    public Map<String, Object> recruit(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                       @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.recruit(token, str(req, "cardId"), str(req, "roomId"),
                str(req, "itemId"), Integer.parseInt(str(req, "cost")))));
    }

    @PostMapping("/api/campaign/room/buy")
    public Map<String, Object> buyRoomItem(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                           @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.buyRoomItem(token, str(req, "itemId"))));
    }

    @PostMapping("/api/campaign/room/buy-map")
    public Map<String, Object> buyMap(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                      @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.buyMap(token, str(req, "areaId"))));
    }

    @PostMapping("/api/campaign/village/point")
    public Map<String, Object> villagePoint(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                           @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.useVillagePoint(token, str(req, "action"))));
    }

    @PostMapping("/api/campaign/cave/loot")
    public Map<String, Object> lootChest(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                         @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.lootChest(token, str(req, "chestId"))));
    }

    @PostMapping("/api/campaign/quest")
    public Map<String, Object> quest(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                     @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.advancePlaceQuest(token, str(req, "id"), str(req, "action"))));
    }

    @GetMapping("/api/campaign/codex")
    public Map<String, Object> codex(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.codex(token));
    }

    @PostMapping("/api/campaign/temple/siege")
    public Map<String, Object> templeSiege(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.runView(campaign.startTempleSiege(token)));
    }

    /** A raider who prefers the old way: their three-a-side Siege (the page plays the ambush and the talk first). */
    @PostMapping("/api/campaign/raider/start")
    public Map<String, Object> raider(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                      @RequestBody(required = false) Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.startRaider(token, str(req, "ambushPoint"))));
    }

    /** Challenge an elemental well: its guardians attack, and a win wakes it. */
    @PostMapping("/api/campaign/well")
    public Map<String, Object> well(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                    @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.startWell(token, str(req, "wellId"))));
    }

    /** Places Bob has just found, in one batch: { ids: [...] }. Each pays once. */
    @PostMapping("/api/campaign/sights")
    public Map<String, Object> sights(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                      @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.findSights(token,
                req != null && req.get("ids") instanceof List<?> list ? list.stream().map(String::valueOf).toList() : List.of())));
    }

    @PostMapping("/api/campaign/spar")
    public Map<String, Object> spar(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.runView(campaign.startSpar(token)));
    }

    @PostMapping("/api/campaign/outer/swear")
    public Map<String, Object> swearSquire(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.runView(campaign.swearSquire(token)));
    }

    @PostMapping("/api/campaign/outer/siege")
    public Map<String, Object> outerSiege(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.runView(campaign.startOuterSiege(token)));
    }

    @PostMapping("/api/campaign/outer/knighting")
    public Map<String, Object> knighting(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.runView(campaign.knightingCeremony(token)));
    }

    /** Act 2 story beats with no battle: { beat: NOTICE | WATCH | FRIENDS } (docs/STORYBOARD.md 2.1-2.3). */
    @PostMapping("/api/campaign/act2/advance")
    public Map<String, Object> act2Advance(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                           @RequestBody(required = false) Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.advanceAct2(token, str(req, "beat"))));
    }

    @PostMapping("/api/campaign/show-sigil")
    public Map<String, Object> showSigil(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.runView(campaign.showSigil(token)));
    }

    @PostMapping("/api/campaign/wild/start")
    public Map<String, Object> wildStart(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                         @RequestBody(required = false) Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.startWild(token, str(req, "cardId"), str(req, "area"))));
    }

    @PostMapping("/api/campaign/squad")
    public Map<String, Object> squad(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                     @RequestBody Map<String, Object> req) {
        return handle(() -> {
            List<String> slots = new java.util.ArrayList<>();
            if (req != null && req.get("slots") instanceof List<?> list) {
                for (Object o : list) slots.add(o == null ? null : String.valueOf(o));
            }
            return campaign.runView(campaign.setSquad(token, slots));
        });
    }

    @PostMapping("/api/campaign/follower")
    public Map<String, Object> follower(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                        @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.runView(campaign.setFollower(token, str(req, "cardId"))));
    }

    @GetMapping("/api/campaign/wild/battle")
    public Map<String, Object> wildBattle(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.wildBattle(token));
    }

    @PostMapping("/api/campaign/wild/play")
    public Map<String, Object> wildPlay(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                        @RequestBody Map<String, Object> req) {
        return handle(() -> campaign.wildPlay(token, str(req, "cardId"), str(req, "targetId")));
    }

    @PostMapping("/api/campaign/wild/end-turn")
    public Map<String, Object> wildEndTurn(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.wildEndTurn(token));
    }

    @PostMapping("/api/campaign/wild/flee")
    public Map<String, Object> wildFlee(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.wildFlee(token));
    }

    @PostMapping("/api/campaign/wild/ultimate")
    public Map<String, Object> wildUltimate(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.wildUltimate(token));
    }

    @PostMapping("/api/campaign/wild/finish")
    public Map<String, Object> wildFinish(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.runView(campaign.finishWild(token)));
    }

    @PostMapping("/api/campaign/arena/start")
    public Map<String, Object> arenaStart(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                          @RequestBody Map<String, Object> req) {
        return handle(() -> {
            String soloToken = campaign.startArena(token, str(req, "kind"), str(req, "cardId"), str(req, "area"),
                    str(req, "roadLandId"), str(req, "challengerId"), str(req, "ambushPoint"));
            Map<String, Object> out = new LinkedHashMap<>(campaign.runView(campaign.view(token)));
            out.put("soloToken", soloToken);
            return out;
        });
    }

    @PostMapping("/api/campaign/settle")
    public Map<String, Object> settle(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.runView(campaign.settle(token)));
    }

    @PostMapping("/api/campaign/arena/retreat")
    public Map<String, Object> arenaRetreat(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.runView(campaign.retreatArena(token)));
    }

    @PostMapping("/api/campaign/abandon")
    public Map<String, Object> abandon(@RequestHeader(value = "X-Campaign-Token", required = false) String token) {
        return handle(() -> campaign.runView(campaign.abandon(token)));
    }

    @GetMapping("/api/campaign/debug")
    public Map<String, Object> debugStatus() {
        return Map.of("enabled", debugGate.isEnabled());
    }

    /** Password-locked playtest jumps (see CampaignService#debugGrant). */
    @PostMapping("/api/campaign/debug/grant")
    public Map<String, Object> debugGrant(@RequestHeader(value = "X-Campaign-Token", required = false) String token,
                                          @RequestBody Map<String, Object> req) {
        return handle(() -> {
            debugGate.check(req == null || req.get("password") == null ? null : String.valueOf(req.get("password")));
            return campaign.runView(campaign.debugGrant(token, str(req, "grant")));
        });
    }

    private AccountUser findUser(String auth) {
        try {
            return accountService.findUser(auth);
        } catch (RuntimeException ex) {
            return null;
        }
    }

    private Map<String, Object> handle(Supplier<Map<String, Object>> action) {
        try {
            return action.get();
        } catch (IllegalArgumentException | IllegalStateException ex) {
            Map<String, Object> err = new LinkedHashMap<>();
            err.put("error", ex.getMessage());
            return err;
        } catch (Exception ex) {
            log.warn("Campaign error", ex);
            Map<String, Object> err = new LinkedHashMap<>();
            err.put("error", ex.getMessage() == null ? "Campaign failed." : ex.getMessage());
            return err;
        }
    }

    private static String str(Map<String, Object> req, String key) {
        if (req == null) return null;
        Object v = req.get(key);
        return v == null ? null : String.valueOf(v).trim();
    }
}
