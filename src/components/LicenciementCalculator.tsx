import { useState, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { simulerLicenciement, type LicenciementInput, type LicenciementResult, type ModePreavis } from '../lib/engine';

// Saisie française : « 2500,50 » vaut 2 500,50 (parseFloat seul s'arrêtait à la virgule).
const nb = (t: string) => parseFloat(t.replace(',', '.')) || 0;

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
  calcul,
  statut,
  highlight = false,
}: {
  title: string;
  amount: number;
  subtitle?: string;
  /** Le calcul du poste, en clair */
  calcul?: string;
  /** Ce qui conditionne le versement du poste */
  statut?: React.ReactNode;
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
      {calcul && <p data-calcul className="text-xs text-gray-700 mt-1 tabular-nums">Calcul : {calcul}</p>}
      {subtitle && <p className="text-xs text-gray-500 mt-1">{subtitle}</p>}
      {statut && <p data-statut className="text-xs text-gray-600 mt-1">{statut}</p>}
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
  const [preavis, setPreavis] = useState<ModePreavis>('travaille');
  // Retour sur la page : les champs reviennent. Ils sont gardés dans le navigateur le temps de la
  // session (sessionStorage), jamais dans l'adresse ni dans une mesure. Lus après le premier rendu.
  const premier = useRef(true);
  useEffect(() => {
    try {
      const g = JSON.parse(sessionStorage.getItem('calc_licenciement') || 'null');
      if (!Array.isArray(g) || g.length !== 9) return;
      setSalaireBrut(String(g[0])); setSalaire3Mois(String(g[1])); setAncienneteAnnees(String(g[2])); setAncienneteMois(String(g[3]));
      setCadre(g[4] === true); setAge(String(g[5])); setSupraLegale(String(g[6])); setJoursConges(String(g[7]));
      if (['dispense', 'travaille', 'demande', 'faute'].includes(g[8])) setPreavis(g[8]);
    } catch { /* stockage refusé ou illisible : valeurs par défaut */ }
  }, []);
  useEffect(() => {
    if (premier.current) { premier.current = false; return; }
    try { sessionStorage.setItem('calc_licenciement', JSON.stringify([salaireBrut, salaire3Mois, ancienneteAnnees, ancienneteMois, cadre, age, supraLegale, joursConges, preavis])); } catch { /* stockage refusé */ }
  }, [salaireBrut, salaire3Mois, ancienneteAnnees, ancienneteMois, cadre, age, supraLegale, joursConges, preavis]);
  // Une seule mesure, sans aucune valeur : le passage volontaire vers l'estimation du chômage. Une fois par session.
  const mesurePassage = () => {
    try {
      if (sessionStorage.getItem('mesure_passage_estimation_are')) return;
      sessionStorage.setItem('mesure_passage_estimation_are', '1');
      (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag?.('event', 'passage_estimation_are');
    } catch { /* stockage refusé : pas de mesure */ }
  };
  // Le résultat se calcule à chaque saisie et se voit à côté des champs, sans défiler
  // (RECETTE §5, règle du 2026-10-11) ; le bouton amène au résultat sur téléphone.
  const result: LicenciementResult = useMemo(() => {
    const input: LicenciementInput = {
      salaireBrutMensuel: nb(salaireBrut),
      salaireBrut3DerniersMois: salaire3Mois ? nb(salaire3Mois) : undefined,
      ancienneteAnnees: parseInt(ancienneteAnnees) || 0,
      ancienneteMois: parseInt(ancienneteMois) || 0,
      cadre,
      age: parseInt(age) || 30,
      indemniteSupraLegale: nb(supraLegale),
      joursCongesAcquis: parseInt(joursConges) || 0,
      preavis,
    };

    return simulerLicenciement(input);
  }, [salaireBrut, salaire3Mois, ancienneteAnnees, ancienneteMois, cadre, age, supraLegale, joursConges, preavis]);
  const showResults = true;
  // Le calcul de chaque poste, écrit en clair sous son montant.
  const moisAnc = (parseInt(ancienneteAnnees) || 0) * 12 + (parseInt(ancienneteMois) || 0);
  const ref = formatEuros(result.salaireReference);
  const calculLegale = result.indemniteLegale <= 0 ? undefined
    : moisAnc <= 120 ? `${ref} × 1/4 × ${formatAnciennete(0, moisAnc)}`
    : `${ref} × 1/4 × 10 ans + ${ref} × 1/3 × ${formatAnciennete(0, moisAnc - 120)}`;
  const calculPreavis = result.preavisMois > 0 ? `${ref} × ${result.preavisMois} mois` : undefined;
  const noteCadre = cadre && result.preavisMois === 3 ? ' Trois mois est la durée courante des conventions collectives pour les cadres. La loi prévoit 1 ou 2 mois.' : '';
  const jc = parseInt(joursConges) || 0;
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
              help="À la fin du préavis. Le droit, lui, s’apprécie à l’envoi de la lettre : 8 mois au moins."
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

            <div className="mb-4">
              <label htmlFor="preavis" className="block text-sm font-semibold text-gray-700 mb-1">Préavis</label>
              <select id="preavis" value={preavis} onChange={(e) => setPreavis(e.target.value as ModePreavis)}
                className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-gray-900 bg-white">
                <option value="dispense">Non travaillé, dispense décidée par l’employeur</option>
                <option value="travaille">Travaillé jusqu’à son terme</option>
                <option value="demande">Dispense à ma demande, acceptée par l’employeur</option>
                <option value="faute">Aucun : faute grave ou lourde</option>
              </select>
              <p className="mt-1 text-xs text-gray-500">Le préavis n’est payé en indemnité que si l’employeur vous en dispense.</p>
            </div>

            {/* Cadre : le bouton fait 44 px de haut (surface de toucher), la glissière garde sa taille */}
            <div className="mb-4 flex items-center">
              <div>
                <span id="cadre-libelle" className="block text-sm font-semibold text-gray-700">
                  Statut cadre
                </span>
                <button
                  type="button"
                  onClick={() => setCadre(!cadre)}
                  className="inline-flex h-11 w-16 items-center rounded-full"
                  aria-pressed={cadre}
                  aria-labelledby="cadre-libelle"
                >
                  <span className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors ${cadre ? 'bg-primary-600' : 'bg-gray-300'}`}>
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform ${
                        cadre ? 'translate-x-8' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
                <p className="text-xs text-gray-500">
                  {cadre ? 'Cadre : préavis de 3 mois, durée courante des conventions collectives' : 'Non-cadre : préavis légal'}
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
                      {result.motifNonEligible}. Les congés payés acquis restent dus. {preavis === 'faute' ? 'Il n’y a pas de préavis.' : 'Le préavis dépend de sa durée et de son sort, détaillés ci-dessous.'} Le chômage est une estimation : France Travail décide après votre inscription.
                    </p>
                  </div>
                )}
                <h3 className="text-lg font-bold text-gray-900 mb-3">
                  Résultat de votre simulation
                </h3>

                {/* Summary Card */}
                <div className="bg-gradient-to-r from-primary-700 to-primary-600 rounded-xl p-5 text-white mb-5 shadow-lg">
                  <p className="text-primary-100 text-sm font-medium">
                    Indemnité légale de licenciement
                  </p>
                  <p className="text-4xl font-bold mt-2">
                    {formatEuros(result.indemniteLegale)}
                  </p>
                  <p className="text-primary-200 text-sm mt-2">
                    <a href="/glossaire/#salaire-de-reference" className="underline text-primary-100 hover:text-white">Salaire de référence</a> retenu : {formatEuros(result.salaireReference)}/mois
                    {' · '}Ancienneté : {formatAnciennete(parseInt(ancienneteAnnees) || 0, parseInt(ancienneteMois) || 0)}
                  </p>
                  {/* Le gros chiffre est l'indemnité seule ; préavis payé, congés et supra-légal viennent à part, seulement s'ils sont dus (test naïf du 2026-12-21). */}
                  {result.totalIndemnites !== result.indemniteLegale && (
                    <p data-total-contenu className="text-primary-100 text-sm mt-2">
                      {result.indemniteCompensatricePreavis > 0 && <>En plus, préavis non travaillé payé (dispense de l’employeur) : {formatEuros(result.indemniteCompensatricePreavis)}.<br /></>}
                      {result.indemniteCongesPayes > 0 && <>En plus, congés payés non pris : {formatEuros(result.indemniteCongesPayes)}.<br /></>}
                      {result.indemniteSupraLegale > 0 && <>En plus, supra-légal saisi : {formatEuros(result.indemniteSupraLegale)}.<br /></>}
                      Total des sommes de rupture : {formatEuros(result.totalIndemnites)}
                    </p>
                  )}
                </div>

                {/* Detailed Results */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                  <ResultCard
                    title="Indemnité légale de licenciement"
                    amount={result.indemniteLegale}
                    subtitle="Art. R1234-2 Code du travail"
                    calcul={calculLegale}
                    statut="Due à partir de 8 mois d’ancienneté à l’envoi de la lettre, sauf faute grave ou lourde. Si votre convention collective prévoit davantage, c’est son montant qui s’applique."
                    highlight
                  />
                  <ResultCard
                    title={preavis === 'travaille' ? 'Salaire du préavis travaillé' : 'Indemnité compensatrice de préavis'}
                    amount={preavis === 'travaille' ? result.salairePreavis : result.indemniteCompensatricePreavis}
                    calcul={preavis === 'dispense' || preavis === 'travaille' ? calculPreavis : undefined}
                    statut={preavis === 'faute' ? 'Pas de préavis en cas de faute grave ou lourde.'
                      : result.preavisMois === 0 ? 'Avant 6 mois d’ancienneté, la durée du préavis vient de la convention collective ou de l’usage : elle n’est pas calculée ici.'
                      : preavis === 'travaille' ? `Salaire normal, versé chaque mois du préavis : il n’entre pas dans le total de rupture.${noteCadre}`
                      : preavis === 'demande' ? `Non due : la dispense vient de vous et l’employeur l’a acceptée (préavis de ${result.preavisMois} mois non payé).${noteCadre}`
                      : `Versée parce que l’employeur vous dispense du préavis. La date de fin du contrat ne change pas.${noteCadre}`}
                  />
                  <ResultCard
                    title="Indemnité de congés payés"
                    amount={result.indemniteCongesPayes}
                    calcul={jc > 0 ? `${formatEuros(nb(salaireBrut) * 12)} × 10 % × ${jc}/30 jours` : undefined}
                    statut="Due quel que soit le motif de la rupture, pour les jours acquis et non pris. Méthode du dixième. Le maintien de salaire s’applique s’il est plus favorable."
                  />
                  {result.indemniteSupraLegale > 0 && (
                    <ResultCard
                      title="Indemnité supra-légale"
                      amount={result.indemniteSupraLegale}
                      statut={<>Montant que vous avez saisi, négocié au-delà du minimum. Il retarde le début du chômage : voir la définition de l’<a href="/glossaire/#indemnite-supra-legale" className="underline">indemnité supra-légale</a>.</>}
                    />
                  )}
                </div>

                {/* ARE Section */}
                <div className="bg-white rounded-xl border-2 border-gray-200 p-6 mb-6">
                  <h4 className="text-lg font-bold text-gray-900 mb-4">
                    Allocation chômage (ARE) : estimation sous conditions
                  </h4>
                  <p className="text-sm text-gray-600 mb-4">
                    L’allocation n’est pas une somme de rupture : elle est versée par France Travail, qui décide seul de vos droits après votre inscription.
                  </p>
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
                    <p className="mt-3 text-sm text-gray-700">
                      <a href="/simulateur-chomage/apres-licenciement/" onClick={mesurePassage} data-passage-are className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline">Quand commencera mon indemnisation ?</a>
                      <br />Le délai dépend des congés payés et du supra-légal, pas du préavis. Dans ce second calcul, saisissez l’indemnité de licenciement réellement perçue, sans le préavis ni les congés.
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
                        <strong>Jour 0 :</strong> notification du licenciement (première présentation de la lettre){preavis === 'faute' ? '. Le contrat prend fin sans préavis' : ''}
                      </p>
                    </div>
                    {result.preavisMois > 0 && (
                      <div className="flex items-center gap-3">
                        <div className="w-3 h-3 rounded-full bg-accent-500 shrink-0" />
                        <p className="text-sm text-gray-700">
                          <strong>{result.preavisMois > 1 ? `Mois 1 à ${result.preavisMois}` : 'Mois 1'} :</strong> préavis de {result.preavisMois} mois, {preavis === 'travaille' ? 'travaillé et payé en salaire' : preavis === 'demande' ? 'non exécuté et non payé (dispense à votre demande)' : 'non travaillé, payé par l’indemnité compensatrice. Le contrat prend fin à son terme'}
                        </p>
                      </div>
                    )}
                    <div className="flex items-center gap-3">
                      <div className="w-3 h-3 rounded-full bg-gray-400 shrink-0" />
                      <p className="text-sm text-gray-700">
                        <strong>Fin du contrat, puis +7 jours :</strong> délai d’attente de France Travail
                      </p>
                    </div>
                    {jc > 0 && (
                      <div className="flex items-center gap-3">
                        <div className="w-3 h-3 rounded-full bg-accent-600 shrink-0" />
                        <p className="text-sm text-gray-700">
                          <strong>+ différé congés payés :</strong> les congés payés à la rupture retardent aussi le premier versement. Le nombre de jours est calculé dans le simulateur chômage
                        </p>
                      </div>
                    )}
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
                        <strong>Après ces délais :</strong> début du versement de l'ARE, si France Travail ouvre vos droits ({formatEuros(result.are.allocationMensuelle)}/mois pendant {formatNombre(result.are.dureeMois)} mois)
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
          <span className="text-sm font-medium text-gray-700">Indemnité légale de licenciement</span>
          <span className="tabular-nums text-xl font-bold text-primary-700">{formatEuros(result.indemniteLegale)}</span>
        </button>
      )}
    </div>
  );
}
