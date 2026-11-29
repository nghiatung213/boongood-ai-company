import soloBanterData from '../data/lore/solo_banter.json';
import duoSkitsData from '../data/lore/duo_skits.json';
import groupSkitsData from '../data/lore/group_skits.json';
import zoneInteractionsData from '../data/lore/zone_interactions.json';
import contextReactionsData from '../data/lore/context_reactions.json';
import { ShuffleBagRegistry } from './ShuffleBag.js';

/**
 * Zero-Token Lore Repository.
 * Bundles all 5 Friends × BoonGood JSON scripts at build time (0 network calls, 0 AI tokens)
 * and indexes them with independent ShuffleBags so dialogue never repeats back-to-back.
 */
export class LoreRepository {
  constructor() {
    this.bags = new ShuffleBagRegistry();

    this.soloByChar = new Map();
    for (const item of soloBanterData.items || []) {
      if (!this.soloByChar.has(item.character_id)) {
        this.soloByChar.set(item.character_id, []);
      }
      this.soloByChar.get(item.character_id).push(item);
    }

    this.duoSkits = duoSkitsData.skits || [];
    this.groupSkits = groupSkitsData.skits || [];

    this.zoneByZoneId = new Map();
    for (const inter of zoneInteractionsData.interactions || []) {
      if (!this.zoneByZoneId.has(inter.zone_id)) {
        this.zoneByZoneId.set(inter.zone_id, []);
      }
      this.zoneByZoneId.get(inter.zone_id).push(inter);
    }

    this.greetings = contextReactionsData.time_of_day_greetings || {};
    this.pokes = contextReactionsData.poke_reactions || {};
    this.workEvents = contextReactionsData.work_events || {};
  }

  static getTimeSlot(date = new Date()) {
    const h = date.getHours() + date.getMinutes() / 60;
    if (h >= 5 && h < 11) return 'morning';
    if (h >= 11 && h < 13.5) return 'noon';
    if (h >= 13.5 && h < 18) return 'afternoon';
    return 'evening';
  }

  pickSoloBanter(characterId, category = null) {
    const pool = this.soloByChar.get(characterId) || [];
    if (!category) {
      return this.bags.pick(`solo:${characterId}`, pool);
    }
    const filtered = pool.filter((item) => item.category === category);
    return this.bags.pick(`solo:${characterId}:${category}`, filtered);
  }

  pickDuoSkit(availableCharSet = null) {
    const pred = availableCharSet
      ? (skit) => skit.participants.every((id) => availableCharSet.has(id))
      : null;
    return this.bags.pick('duo_skits', this.duoSkits, pred);
  }

  pickGroupSkit(availableCharSet = null, { requireMidJoiner = false } = {}) {
    const pred = (skit) => {
      if (requireMidJoiner && !skit.mid_joiner) return false;
      if (availableCharSet && !skit.participants.every((id) => availableCharSet.has(id))) {
        return false;
      }
      return true;
    };
    const bagKey = requireMidJoiner ? 'group_skits:mid_joiner' : 'group_skits';
    const source = requireMidJoiner
      ? this.groupSkits.filter((s) => Boolean(s.mid_joiner))
      : this.groupSkits;
    return this.bags.pick(bagKey, source, availableCharSet ? pred : null);
  }

  getGroupSkitById(skitId) {
    return this.groupSkits.find((s) => s.id === skitId) || null;
  }

  getDuoSkitById(skitId) {
    return this.duoSkits.find((s) => s.id === skitId) || null;
  }

  pickZoneInteraction(zoneId, availableCharSet = null) {
    const pool = this.zoneByZoneId.get(zoneId) || [];
    if (pool.length === 0) return null;
    if (availableCharSet) {
      const match = this.bags.pick(`zone:${zoneId}`, pool, (it) =>
        it.participants.every((id) => availableCharSet.has(id))
      );
      if (match) return match;
    }
    return this.bags.pick(`zone:${zoneId}`, pool);
  }

  pickGreeting(characterId, timeSlot = null) {
    const slot = timeSlot || LoreRepository.getTimeSlot();
    const pool = this.greetings?.[slot]?.[characterId] || [];
    return this.bags.pick(`greet:${slot}:${characterId}`, pool);
  }

  pickPokeReaction(characterId, levelNumber = 1) {
    const clamped = Math.max(1, Math.min(3, Math.round(levelNumber)));
    const levelKey = `level_${clamped}`;
    const pool = this.pokes?.[characterId]?.[levelKey] || [];
    return this.bags.pick(`poke:${characterId}:${levelKey}`, pool);
  }

  pickWorkEventReaction(eventType, characterId) {
    const pool = this.workEvents?.[eventType]?.[characterId] || [];
    return this.bags.pick(`work:${eventType}:${characterId}`, pool);
  }

  getStats() {
    let soloCount = 0;
    for (const arr of this.soloByChar.values()) soloCount += arr.length;
    let zoneCount = 0;
    for (const arr of this.zoneByZoneId.values()) zoneCount += arr.length;
    return {
      soloCount,
      duoCount: this.duoSkits.length,
      groupCount: this.groupSkits.length,
      groupWithMidJoinerCount: this.groupSkits.filter((s) => Boolean(s.mid_joiner)).length,
      zoneCount,
      zonesCovered: this.zoneByZoneId.size,
    };
  }
}
