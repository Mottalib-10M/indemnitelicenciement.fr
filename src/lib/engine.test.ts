import { describe, it, expect } from 'vitest';
import {
  calculateIndemniteLegale,
  calculatePreavis,
  calculateCongesPayes,
  calculateARE,
  calculateDiffereSpecifique,
  calculateSalaireReference,
  simulerLicenciement,
} from './engine';

describe('calculateSalaireReference', () => {
  it('retourne la moyenne 12 mois quand elle est plus élevée', () => {
    expect(calculateSalaireReference(3000, 2800)).toBe(3000);
  });

  it('retourne la moyenne 3 mois quand elle est plus élevée', () => {
    expect(calculateSalaireReference(3000, 3500)).toBe(3500);
  });

  it('retourne la moyenne 12 mois quand 3 mois non fourni', () => {
    expect(calculateSalaireReference(3000)).toBe(3000);
  });
});

describe('calculateIndemniteLegale', () => {
  it('calcule pour moins de 10 ans (1/4 mois par année)', () => {
    // 3000€ × 1/4 × 5 ans = 3750€
    expect(calculateIndemniteLegale(3000, 5, 0)).toBe(3750);
  });

  it('calcule pour exactement 10 ans', () => {
    // 3000€ × 1/4 × 10 = 7500€
    expect(calculateIndemniteLegale(3000, 10, 0)).toBe(7500);
  });

  it('calcule pour plus de 10 ans (1/3 au-delà)', () => {
    // 3000€ × 1/4 × 10 + 3000€ × 1/3 × 5 = 7500 + 5000 = 12500€
    expect(calculateIndemniteLegale(3000, 15, 0)).toBe(12500);
  });

  it('gère les années partielles (mois)', () => {
    // 3000€ × 1/4 × 5.5 = 4125€
    expect(calculateIndemniteLegale(3000, 5, 6)).toBe(4125);
  });

  it('gère les années partielles au-delà de 10 ans', () => {
    // 3000€ × 1/4 × 10 + 3000€ × 1/3 × 2.5 = 7500 + 2500 = 10000€
    expect(calculateIndemniteLegale(3000, 12, 6)).toBe(10000);
  });

  it('retourne 0 pour ancienneté insuffisante (< 8 mois)', () => {
    expect(calculateIndemniteLegale(3000, 0, 7)).toBe(0);
    expect(calculateIndemniteLegale(3000, 0, 5)).toBe(0);
  });

  it('calcule correctement à exactement 8 mois', () => {
    // 3000€ × 1/4 × (8/12) = 500€
    expect(calculateIndemniteLegale(3000, 0, 8)).toBe(500);
  });

  it('retourne 0 pour ancienneté zéro', () => {
    expect(calculateIndemniteLegale(3000, 0, 0)).toBe(0);
  });
});

describe('calculatePreavis', () => {
  it('retourne 0 pour moins de 6 mois (non-cadre)', () => {
    expect(calculatePreavis(0, false)).toBe(0);
  });

  it('retourne 1 mois entre 6 mois et 2 ans (non-cadre)', () => {
    expect(calculatePreavis(1, false)).toBe(1);
  });

  it('retourne 2 mois pour 2 ans et plus (non-cadre)', () => {
    expect(calculatePreavis(2, false)).toBe(2);
    expect(calculatePreavis(10, false)).toBe(2);
  });

  it('retourne 3 mois pour un cadre (quelle que soit l\'ancienneté)', () => {
    expect(calculatePreavis(1, true)).toBe(3);
    expect(calculatePreavis(5, true)).toBe(3);
    expect(calculatePreavis(15, true)).toBe(3);
  });
});

describe('calculateCongesPayes', () => {
  it('calcule l\'indemnité compensatrice de congés payés', () => {
    // 36000€ × 10% × 15/30 = 1800€
    expect(calculateCongesPayes(36000, 15)).toBe(1800);
  });

  it('calcule pour tous les jours acquis (30 jours)', () => {
    // 36000€ × 10% × 30/30 = 3600€
    expect(calculateCongesPayes(36000, 30)).toBe(3600);
  });

  it('retourne 0 pour 0 jours acquis', () => {
    expect(calculateCongesPayes(36000, 0)).toBe(0);
  });

  it('retourne 0 pour jours négatifs', () => {
    expect(calculateCongesPayes(36000, -5)).toBe(0);
  });
});

describe('calculateARE', () => {
  it('calcule l\'ARE et retient la formule la plus avantageuse', () => {
    const result = calculateARE(3000, 730, 40);
    expect(result.sjr).toBeGreaterThan(0);
    expect(result.allocationJournaliere).toBeGreaterThan(0);
    expect(result.allocationMensuelle).toBeGreaterThan(0);
    expect(result.dureeJours).toBe(548); // 730 jours × 0,75, soit 18 mois
  });

  it('applique la durée max standard avant 55 ans (548 jours)', () => {
    const result = calculateARE(3000, 800, 40);
    expect(result.dureeJours).toBe(548); // plafonné
  });

  it('applique les durées allongées à 55 et à 57 ans', () => {
    expect(calculateARE(3000, 1000, 55).dureeJours).toBe(685); // 22,5 mois
    expect(calculateARE(3000, 1200, 58).dureeJours).toBe(822); // 27 mois
  });

  it('retourne 0 jours si affiliation insuffisante', () => {
    const result = calculateARE(3000, 100, 40);
    expect(result.dureeJours).toBe(0);
  });

  it('choisit la formule 1 (40.4% + 12.95€) pour salaires moyens', () => {
    // Pour un salaire moyen, la formule 1 est souvent plus avantageuse
    const result = calculateARE(2000, 500, 35);
    expect(result.formuleRetenue).toContain('40,4%');
  });

  it('le SJR est plafonné pour les hauts salaires', () => {
    const result = calculateARE(15000, 500, 35);
    expect(result.sjr).toBeLessThanOrEqual(943);
  });
});

describe('calculateDiffereSpecifique', () => {
  it('calcule le différé spécifique', () => {
    // 11 180 € / 111,8 = 100 jours (diviseur 2026)
    expect(calculateDiffereSpecifique(11180)).toBe(100);
  });

  it('plafonne à 150 jours', () => {
    expect(calculateDiffereSpecifique(100000)).toBe(150);
  });

  it('retourne 0 pour indemnité nulle', () => {
    expect(calculateDiffereSpecifique(0)).toBe(0);
  });

  it('retourne 0 pour indemnité négative', () => {
    expect(calculateDiffereSpecifique(-1000)).toBe(0);
  });
});

describe('simulerLicenciement', () => {
  it('effectue une simulation complète', () => {
    const result = simulerLicenciement({
      salaireBrutMensuel: 3000,
      ancienneteAnnees: 5,
      ancienneteMois: 0,
      cadre: false,
      age: 40,
      joursCongesAcquis: 10,
    });

    expect(result.eligible).toBe(true);
    expect(result.indemniteLegale).toBe(3750);
    expect(result.preavisMois).toBe(2);
    expect(result.indemniteCompensatricePreavis).toBe(6000);
    expect(result.indemniteCongesPayes).toBeGreaterThan(0);
    expect(result.totalIndemnites).toBeGreaterThan(0);
    expect(result.are.allocationJournaliere).toBeGreaterThan(0);
  });

  it('retourne non éligible pour ancienneté insuffisante', () => {
    const result = simulerLicenciement({
      salaireBrutMensuel: 3000,
      ancienneteAnnees: 0,
      ancienneteMois: 5,
      cadre: false,
      age: 30,
    });

    expect(result.eligible).toBe(false);
    expect(result.indemniteLegale).toBe(0);
    expect(result.motifNonEligible).toContain('Ancienneté insuffisante');
  });

  // Art. L1234-1 du Code du travail (code.travail.gouv.fr, fiche « Préavis de
  // licenciement », relevée le 2026-10-31) : 1 mois de préavis entre 6 mois et
  // 2 ans d'ancienneté. Les mois au-delà des années complètes comptent.
  it('compte 1 mois de préavis à 0 an et 11 mois (audit du 2026-10-28)', () => {
    const result = simulerLicenciement({
      salaireBrutMensuel: 2000,
      ancienneteAnnees: 0,
      ancienneteMois: 11,
      cadre: false,
      age: 30,
    });
    expect(result.eligible).toBe(true);
    expect(result.preavisMois).toBe(1);
    expect(result.indemniteCompensatricePreavis).toBe(2000);
    expect(result.indemniteLegale).toBeCloseTo(458.33, 2);
    expect(result.totalIndemnites).toBeCloseTo(2458.33, 2);
  });

  it('garde préavis et congés sous 8 mois, sans indemnité légale', () => {
    const result = simulerLicenciement({
      salaireBrutMensuel: 2000,
      ancienneteAnnees: 0,
      ancienneteMois: 6,
      cadre: false,
      age: 30,
      joursCongesAcquis: 15,
    });
    expect(result.eligible).toBe(false);
    expect(result.indemniteLegale).toBe(0);
    expect(result.preavisMois).toBe(1);
    expect(result.indemniteCompensatricePreavis).toBe(2000);
    expect(result.indemniteCongesPayes).toBe(1200);
    expect(result.totalIndemnites).toBe(3200);
  });

  it('compte 2 mois de préavis à 1 an et 12 mois cumulés = 24 mois', () => {
    expect(calculatePreavis(1, false, 11)).toBe(1);
    expect(calculatePreavis(2, false, 0)).toBe(2);
    expect(calculatePreavis(0, false, 5)).toBe(0);
  });

  it('utilise le salaire de référence le plus favorable', () => {
    const result = simulerLicenciement({
      salaireBrutMensuel: 3000,
      salaireBrut3DerniersMois: 3500,
      ancienneteAnnees: 5,
      ancienneteMois: 0,
      cadre: false,
      age: 40,
    });

    expect(result.salaireReference).toBe(3500);
    // 3500 × 1/4 × 5 = 4375
    expect(result.indemniteLegale).toBe(4375);
  });
});

// Avis du testeur du 2026-12-20 : le seuil de huit mois et le sort du préavis.
describe('avis du 2026-12-20 : postes séparés selon le sort du préavis', () => {
  const base = { salaireBrutMensuel: 3000, ancienneteMois: 0, cadre: false, age: 35 };
  it('non-cadre 3 000 €, 5 ans, dispense par l’employeur : 3 750 + 6 000 = 9 750', () => {
    const r = simulerLicenciement({ ...base, ancienneteAnnees: 5 });
    expect([r.indemniteLegale, r.indemniteCompensatricePreavis, r.salairePreavis, r.totalIndemnites]).toEqual([3750, 6000, 0, 9750]);
    expect(r.modePreavis).toBe('dispense');
  });
  it('préavis travaillé : 6 000 € de salaire, hors total ; total = 3 750', () => {
    const r = simulerLicenciement({ ...base, ancienneteAnnees: 5, preavis: 'travaille' });
    expect([r.indemniteCompensatricePreavis, r.salairePreavis, r.totalIndemnites, r.preavisMois]).toEqual([0, 6000, 3750, 2]);
  });
  it('dispense demandée par le salarié : ni indemnité compensatrice ni salaire', () => {
    const r = simulerLicenciement({ ...base, ancienneteAnnees: 5, preavis: 'demande' });
    expect([r.indemniteCompensatricePreavis, r.salairePreavis, r.totalIndemnites]).toEqual([0, 0, 3750]);
  });
  it('faute grave ou lourde : ni indemnité légale ni préavis, les congés restent dus', () => {
    const r = simulerLicenciement({ ...base, ancienneteAnnees: 5, preavis: 'faute', joursCongesAcquis: 10 });
    expect([r.indemniteLegale, r.preavisMois, r.indemniteCompensatricePreavis, r.salairePreavis]).toEqual([0, 0, 0, 0]);
    expect(r.eligible).toBe(false); expect(r.motifNonEligible).toMatch(/faute/);
    expect(r.indemniteCongesPayes).toBe(1200); expect(r.totalIndemnites).toBe(1200);
  });
  it('7 mois : pas d’indemnité légale, 1 mois de préavis ; 8 mois : 500 + 3 000 = 3 500', () => {
    const r7 = simulerLicenciement({ ...base, ancienneteAnnees: 0, ancienneteMois: 7 });
    expect([r7.eligible, r7.indemniteLegale, r7.preavisMois, r7.totalIndemnites]).toEqual([false, 0, 1, 3000]);
    const r8 = simulerLicenciement({ ...base, ancienneteAnnees: 0, ancienneteMois: 8 });
    expect([r8.eligible, r8.indemniteLegale, r8.indemniteCompensatricePreavis, r8.totalIndemnites]).toEqual([true, 500, 3000, 3500]);
  });
  it('10 ans : 7 500 + 6 000 = 13 500 ; 10 ans et 1 mois : 7 500 + 3 000 × 1/3 × 1/12 = 7 583,33', () => {
    expect(simulerLicenciement({ ...base, ancienneteAnnees: 10 }).totalIndemnites).toBe(13500);
    const r = simulerLicenciement({ ...base, ancienneteAnnees: 10, ancienneteMois: 1 });
    expect(r.indemniteLegale).toBe(7583.33); expect(r.totalIndemnites).toBe(13583.33);
  });
  it('exemples de service-public (F987) : 3 ans 6 mois à 1 500 € = 1 312,50 ; 12 ans 9 mois = 5 125', () => {
    expect(calculateIndemniteLegale(1500, 3, 6)).toBe(1312.5);
    expect(calculateIndemniteLegale(1500, 12, 9)).toBe(5125);
  });
  it('moyenne des 3 derniers mois plus favorable, congés et supra-légal : chaque poste séparé', () => {
    const r = simulerLicenciement({ ...base, ancienneteAnnees: 5, salaireBrut3DerniersMois: 3600, joursCongesAcquis: 10, indemniteSupraLegale: 5000, preavis: 'travaille' });
    expect(r.salaireReference).toBe(3600); expect(r.indemniteLegale).toBe(4500); expect(r.salairePreavis).toBe(7200);
    expect(r.indemniteCongesPayes).toBe(1200); expect(r.totalIndemnites).toBe(4500 + 1200 + 5000);
    expect(r.differeSpecifiqueJours).toBe(Math.floor(5000 / 111.8));
  });
});

import { getSpec } from './mini-specs';
describe('mini-simulateurs : hypothèse du préavis affichée (5 ans, 2 500 €)', () => {
  it('total avec préavis non travaillé et total sans préavis, même hypothèse que le simulateur', () => {
    for (const k of ['legale', 'total']) {
      const o = getSpec(k).run({ s: 2500, a: 5 });
      expect(o.note).toContain('préavis non travaillé, dispense décidée par l’employeur');
      const sans = o.rows.find(([l]) => l === 'Total sans préavis, congés compris')![1].replace(/\s/g, '');
      const avec = (k === 'total' ? o.head[1] : o.rows.find(([l]) => l.startsWith('Total, préavis'))![1]).replace(/\s/g, '');
      expect(Number(avec.replace('€', '')) - Number(sans.replace('€', ''))).toBe(5000);
    }
  });
});

// Test naïf du 2026-12-21 : le calculateur part d'un préavis travaillé, le gros chiffre est l'indemnité légale seule.
describe('test naïf du 2026-12-21 : indemnité seule par défaut, ARE cohérente', () => {
  it('2 400 €, 12 ans, préavis travaillé : indemnité 7 600 €, aucun préavis payé dans le total', () => {
    const r = simulerLicenciement({ salaireBrutMensuel: 2400, ancienneteAnnees: 12, ancienneteMois: 0, cadre: false, age: 45, preavis: 'travaille' });
    expect([r.indemniteLegale, r.indemniteCompensatricePreavis, r.totalIndemnites]).toEqual([7600, 0, 7600]);
  });
  it('ARE : 1 800 € brut → 1 112,70 €/mois ; 3 000 € (valeurs par défaut) → 1 686,60 €/mois', () => {
    expect(calculateARE(1800, 913, 24).allocationMensuelle).toBeCloseTo(1112.7, 2);
    expect(calculateARE(3000, 1826, 35).allocationMensuelle).toBeCloseTo(1686.6, 2);
  });
});
