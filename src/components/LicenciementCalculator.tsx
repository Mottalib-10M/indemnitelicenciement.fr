import { useState, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { simulerLicenciement, type LicenciementInput, type LicenciementResult } from '../lib/engine';

// Montant rond : sans décimales ; sinon deux décimales (« 1 686,60 € », pas « 1 686,6 € »).
function formatEuros(amount: number): string {
  const centimes = Math.round(amount * 100) / 100;
  const decimales = Number.isInteger(centimes) ? 0 : 2;
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(centimes);
}

const formatNombre = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

// « 8 mois », « 1 an », « 12 ans et 6 mois »
function formatAnciennete(annees: number, mois: number): string {
  const total = annees * 12 + mois;
  const a = Math.floor(total / 12);
  const m = total % 12;
  const partA = a > 0 ? `${a} ${a > 1 ? 'ans' : 'an'}` : '';
  const partM = m > 0 ? `${m} mois` : '';
  return [partA, partM].filter(Boolean).join(' et ') || '0 mois';
}

function InputField({
  label,
  id,
  type = 'number',
  value,
  onChange,
  min,
  max,
  step,
  suffix,
  help,
}: {
  label: string;
  id: string;
  type?: string;
  value: number | string;
  onChange: (v: string) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  help?: string;
}) {
  // Le champ qu'on remplit garde son texte brut ; sinon on montre les milliers
  // separes. Mettre en forme pendant la frappe reecrirait la saisie.
  const [actif, setActif] = useState(false);
  // Au focus, tout le texte est sélectionné juste après le rendu, avant la première frappe, et le
  // relâchement du clic n'annule pas la sélection : taper « 12 » donne « 12 », pas « 012 » (§17.7).
  const input = useRef<HTMLInputElement>(null);
  const selectPending = useRef(false);
  const guardMouseUp = useRef(false);
  useLayoutEffect(() => { if (selectPending.current) { selectPending.current = false; input.current?.select(); } });
  const [over, setOver] = useState(false);
  // Texte trop grand gardé à l'écran pendant la frappe (« 12 » dans un champ borné à 11 reste « 12 »
  // jusqu'à la sortie du champ) ; le calcul reçoit déjà le maximum, l'affichage y revient au blur.
  const [brut, setBrut] = useState<string | null>(null);
  const saisir = (brut: string) => {
    if (type !== "number") return onChange(brut);
    const v = brut.replace(/[^\d.,]/g, "");
    const n = parseFloat(v.replace(",", "."));
    // Valeur trop grande : ramenée au maximum et signalée, jamais ignorée en silence.
    const trop = max !== undefined && Number.isFinite(n) && n > max;
    setOver(trop);
    setBrut(trop ? v : null);
    onChange(trop ? String(max) : v);
  };
  const formateFr = (v: string | number) => {
    const s = String(v ?? "");
    if (s === "") return s;
    const n = parseFloat(s.replace(/[\s\u00a0\u202f]/g, "").replace(",", "."));
    return Number.isFinite(n) ? Math.round(n).toLocaleString("fr-FR") : s;
  };
  return (
    <div className="mb-4">
      <label htmlFor={id} className="block text-sm font-semibold text-gray-700 mb-1">
        {label}
      </label>
      <div className="relative">
        <input
          ref={input}
          type={type === "number" ? "text" : type}
          inputMode={type === "number" ? "decimal" : undefined}
          id={id}
          value={type === "number" && !actif ? formateFr(value) : (brut ?? value)}
          onChange={(e) => saisir(e.target.value)}
          onFocus={() => { setActif(true); selectPending.current = true; guardMouseUp.current = true; }}
          onMouseUp={(e) => { if (guardMouseUp.current) { guardMouseUp.current = false; e.preventDefault(); } }}
          onBlur={() => { setActif(false); setBrut(null); guardMouseUp.current = false; }}
          min={min}
          max={max}
          className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors text-gray-900 bg-white"
        />
        {suffix && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-600 text-sm pointer-events-none">
            {suffix}
          </span>
        )}
      </div>
      {over
        ? <p role="status" className="mt-1 text-xs font-medium text-amber-700">Maximum : {formateFr(max ?? 0)}{suffix ? ` ${suffix}` : ""}</p>
        : help && <p className="mt-1 text-xs text-gray-500">{help}</p>}
    </div>
  );
}

function ResultCard({
  title,
  amount,
  subtitle,
  highlight = false,
}: {
  title: string;
  amount: number;
  subtitle?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`p-4 rounded-xl border-2 ${
        highlight
          ? 'border-primary-600 bg-primary-50 shadow-lg'
          : 'border-gray-200 bg-white'
      }`}
    >
      <p className="text-sm font-medium text-gray-600">{title}</p>
      <p
        className={`text-2xl font-bold mt-1 ${
          highlight ? 'text-primary-700' : 'text-gray-900'
        }`}
      >
        {formatEuros(amount)}
      </p>
      {subtitle && <p className="text-xs text-gray-500 mt-1">{subtitle}</p>}
    </div>
  );
}

export default function LicenciementCalculator() {
  const [salaireBrut, setSalaireBrut] = useState('3000');
  const [salaire3Mois, setSalaire3Mois] = useState('');
  const [ancienneteAnnees, setAncienneteAnnees] = useState('5');
  const [ancienneteMois, setAncienneteMois] = useState('0');
  const [cadre, setCadre] = useState(false);
  const [age, setAge] = useState('35');
  const [supraLegale, setSupraLegale] = useState('0');
  const [joursConges, setJoursConges] = useState('0');
  // Le résultat se calcule à chaque saisie et se voit à côté des champs, sans défiler
  // (RECETTE §5, règle du 2026-10-11) ; le bouton amène au résultat sur téléphone.
  const result: LicenciementResult = useMemo(() => {
    const input: LicenciementInput = {
      salaireBrutMensuel: parseFloat(salaireBrut) || 0,
      salaireBrut3DerniersMois: salaire3Mois ? parseFloat(salaire3Mois) : undefined,
      ancienneteAnnees: parseInt(ancienneteAnnees) || 0,
      ancienneteMois: parseInt(ancienneteMois) || 0,
      cadre,
      age: parseInt(age) || 30,
      indemniteSupraLegale: parseFloat(supraLegale) || 0,
      joursCongesAcquis: parseInt(joursConges) || 0,
    };

    return simulerLicenciement(input);
  }, [salaireBrut, salaire3Mois, ancienneteAnnees, ancienneteMois, cadre, age, supraLegale, joursConges]);
  const showResults = true;
  const resultat = useRef<HTMLDivElement>(null);
  const handleCalcul = useCallback(() => {
    resultat.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);
  // Téléphone : tant que le résultat est sous l'écran, une barre collante en bas montre le total.
  const [dessous, setDessous] = useState(false);
  useEffect(() => {
    const el = resultat.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setDessous(!e.isIntersecting && e.boundingClientRect.top > 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="max-w-6xl mx-auto" id="calculateur">
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-clip">
        {/* Header */}
        <div className="bg-gradient-to-r from-primary-700 to-primary-600 px-5 py-3 md:px-6 md:py-4 text-white">
          <h2 className="text-xl md:text-2xl font-bold text-white">
            Calculateur d'indemnité de licenciement 2026
          </h2>
          <p className="mt-1 text-primary-100 text-sm">
            Estimez vos droits : indemnité légale, préavis, congés payés et allocation chômage (ARE)
          </p>
        </div>

        <div className="lg:grid lg:grid-cols-2 lg:items-start">
        {/* Form */}
        <form data-calc-form className="p-5 md:p-6" onSubmit={(e) => { e.preventDefault(); handleCalcul(); }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
            <InputField
              label="Salaire brut mensuel"
              id="salaire-brut"
              value={salaireBrut}
              onChange={setSalaireBrut}
              min={0}
              max={1000000}
              step="any"
              suffix="EUR/mois"
              help="Moyenne des 12 derniers mois"
            />
            <InputField
              label="Moyenne 3 derniers mois (optionnel)"
              id="salaire-3mois"
              value={salaire3Mois}
              onChange={setSalaire3Mois}
              min={0}
              max={1000000}
              step="any"
              suffix="EUR/mois"
              help="Si différente de la moyenne sur 12 mois"
            />
            <InputField
              label="Ancienneté (années)"
              id="anciennete-annees"
              value={ancienneteAnnees}
              onChange={setAncienneteAnnees}
              min={0}
              max={50}
              step={1}
              suffix="ans"
            />
            <InputField
              label="Ancienneté (mois supplémentaires)"
              id="anciennete-mois"
              value={ancienneteMois}
              onChange={setAncienneteMois}
              min={0}
              max={11}
              step={1}
              suffix="mois"
            />
            <InputField
              label="Âge"
              id="age"
              value={age}
              onChange={setAge}
              min={16}
              max={67}
              step={1}
              suffix="ans"
            />
            <InputField
              label="Jours de congés acquis non pris"
              id="jours-conges"
              value={joursConges}
              onChange={setJoursConges}
              min={0}
              max={60}
              step={1}
              suffix="jours"
            />
            <InputField
              label="Indemnité supra-légale (optionnel)"
              id="supra-legale"
              value={supraLegale}
              onChange={setSupraLegale}
              min={0}
              max={10000000}
              step="any"
              suffix="EUR"
              help="Montant négocié au-delà du légal"
            />

            {/* Cadre toggle */}
            <div className="mb-4 flex items-center">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Statut cadre
                </label>
                <button
                  type="button"
                  onClick={() => setCadre(!cadre)}
                  className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors ${
                    cadre ? 'bg-primary-600' : 'bg-gray-300'
                  }`}
                  aria-pressed={cadre}
                  aria-label="Statut cadre"
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform ${
                      cadre ? 'translate-x-8' : 'translate-x-1'
                    }`}
                  />
                </button>
                <p className="mt-1 text-xs text-gray-500">
                  {cadre ? 'Cadre, préavis 3 mois' : 'Non-cadre'}
                </p>
              </div>
            </div>
          </div>

          {/* Calculate Button */}
          <button
            type="submit"
            className="w-full mt-2 bg-primary-700 hover:bg-primary-800 text-white font-bold py-3.5 px-6 rounded-xl transition-colors text-lg shadow-lg hover:shadow-xl cursor-pointer"
          >
            Calculer mes indemnités
          </button>
        </form>

        {/* Results */}
        {showResults && result && (
          <div ref={resultat} data-resultat aria-live="polite" className="scroll-mt-20 border-t border-gray-100 bg-gray-50 p-5 md:p-6 lg:border-l lg:border-t-0">
            <>
                {!result.eligible && (
                  <div className="bg-accent-50 border-2 border-accent-400 rounded-xl p-4 mb-5 text-center">
                    <p className="text-accent-800 font-semibold">
                      Non éligible à l'indemnité légale
                    </p>
                    <p className="text-accent-700 mt-1 text-sm">
                      {result.motifNonEligible}. Le préavis, les congés payés et le chômage restent dus.
                    </p>
                  </div>
                )}
                <h3 className="text-lg font-bold text-gray-900 mb-3">
                  Résultat de votre simulation
                </h3>

                {/* Summary Card */}
                <div className="bg-gradient-to-r from-primary-700 to-primary-600 rounded-xl p-5 text-white mb-5 shadow-lg">
                  <p className="text-primary-100 text-sm font-medium">
                    Total estimatif des indemnités
                  </p>
                  <p className="text-4xl font-bold mt-2">
                    {formatEuros(result.totalIndemnites)}
                  </p>
                  <p className="text-primary-200 text-sm mt-2">
                    Salaire de référence retenu : {formatEuros(result.salaireReference)}/mois
                    {' · '}Ancienneté : {formatAnciennete(parseInt(ancienneteAnnees) || 0, parseInt(ancienneteMois) || 0)}
                  </p>
                </div>

                {/* Detailed Results */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                  <ResultCard
                    title="Indemnité légale de licenciement"
                    amount={result.indemniteLegale}
                    subtitle="Art. R1234-2 Code du travail"
                    highlight
                  />
                  <ResultCard
                    title="Indemnité compensatrice de préavis"
                    amount={result.indemniteCompensatricePreavis}
                    subtitle={result.preavisMois > 0 ? `${result.preavisMois} mois de préavis` : 'Pas de préavis légal avant 6 mois'}
                  />
                  <ResultCard
                    title="Indemnité de congés payés"
                    amount={result.indemniteCongesPayes}
                    subtitle="Méthode du 1/10e"
                  />
                  {result.indemniteSupraLegale > 0 && (
                    <ResultCard
                      title="Indemnité supra-légale"
                      amount={result.indemniteSupraLegale}
                      subtitle="Montant négocié"
                    />
                  )}
                </div>

                {/* ARE Section */}
                <div className="bg-white rounded-xl border-2 border-gray-200 p-6 mb-6">
                  <h4 className="text-lg font-bold text-gray-900 mb-4">
                    Allocation chômage (ARE)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-4">
                    <div>
                      <p className="text-sm text-gray-500">Montant journalier</p>
                      <p className="text-xl font-bold text-gray-900">
                        {formatEuros(result.are.allocationJournaliere)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Montant mensuel estimé</p>
                      <p className="text-xl font-bold text-primary-700">
                        {formatEuros(result.are.allocationMensuelle)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Durée d'indemnisation</p>
                      <p className="text-xl font-bold text-gray-900">
                        {result.are.dureeJours} jours ({formatNombre(result.are.dureeMois)} mois)
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 pt-4 border-t border-gray-100">
                    <p className="text-xs text-gray-500">
                      SJR : {formatEuros(result.are.sjr)} · Formule : {result.are.formuleRetenue}
                    </p>
                  </div>
                </div>

                {/* Timeline */}
                <div className="bg-white rounded-xl border-2 border-gray-200 p-6">
                  <h4 className="text-lg font-bold text-gray-900 mb-4">
                    Calendrier prévisionnel
                  </h4>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-3 h-3 rounded-full bg-secondary-500 shrink-0" />
                      <p className="text-sm text-gray-700">
                        <strong>Jour 0 :</strong> Notification du licenciement
                      </p>
                    </div>
                    {result.preavisMois > 0 && (
                      <div className="flex items-center gap-3">
                        <div className="w-3 h-3 rounded-full bg-accent-500 shrink-0" />
                        <p className="text-sm text-gray-700">
                          <strong>{result.preavisMois > 1 ? `Mois 1 à ${result.preavisMois}` : 'Mois 1'} :</strong> préavis ({result.preavisMois} mois)
                        </p>
                      </div>
                    )}
                    <div className="flex items-center gap-3">
                      <div className="w-3 h-3 rounded-full bg-gray-400 shrink-0" />
                      <p className="text-sm text-gray-700">
                        <strong>+7 jours :</strong> Carence incompressible France Travail
                      </p>
                    </div>
                    {result.differeSpecifiqueJours > 0 && (
                      <div className="flex items-center gap-3">
                        <div className="w-3 h-3 rounded-full bg-accent-600 shrink-0" />
                        <p className="text-sm text-gray-700">
                          <strong>+{result.differeSpecifiqueJours} jours :</strong> Différé spécifique (indemnité supra-légale)
                        </p>
                      </div>
                    )}
                    <div className="flex items-center gap-3">
                      <div className="w-3 h-3 rounded-full bg-primary-500 shrink-0" />
                      <p className="text-sm text-gray-700">
                        <strong>Après carence :</strong> début du versement de l'ARE ({formatEuros(result.are.allocationMensuelle)}/mois pendant {formatNombre(result.are.dureeMois)} mois)
                      </p>
                    </div>
                  </div>
                </div>

                {/* Disclaimer */}
                <div className="mt-6 bg-accent-50 border border-accent-200 rounded-lg p-4">
                  <p className="text-xs text-accent-800">
                    <strong>Avertissement :</strong> Cette simulation est indicative et basée sur les barèmes légaux 2026.
                    Votre convention collective peut prévoir des dispositions plus favorables.
                    Pour un calcul précis, consultez un avocat en droit du travail ou votre représentant syndical.
                  </p>
                </div>
            </>
          </div>
        )}
        </div>
      </div>
      {dessous && (
        <button type="button" aria-hidden="true" tabIndex={-1} onClick={handleCalcul}
          className="fixed inset-x-0 bottom-0 z-40 flex items-baseline justify-between gap-3 border-t border-primary-200 bg-primary-50 px-4 py-3 text-left shadow-lg lg:hidden">
          <span className="text-sm font-medium text-gray-700">Total estimatif des indemnités</span>
          <span className="tabular-nums text-xl font-bold text-primary-700">{formatEuros(result.totalIndemnites)}</span>
        </button>
      )}
    </div>
  );
}
