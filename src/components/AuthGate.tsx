import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, Sprout } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';

const HERO_IMG = '/src/assets/images/hero_farm_aerial_1798015731937.jpg';
const CROP_IMG = '/src/assets/images/crop_field_scouting_1798015732739.jpg';
const DAIRY_IMG = '/src/assets/images/dairy_livestock_pasture_1798015732490.jpg';
const FLEET_IMG = '/src/assets/images/farm_tractor_fleet_1798015735226.jpg';

export function AuthGate() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSignIn = async () => {
    setBusy(true);
    setError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Sign-in was cancelled or blocked by browser popup settings.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen text-[#141D17] flex flex-col relative">
      <div className="glass-backdrop" aria-hidden="true">
        <span className="glass-orb glass-orb-1" />
        <span className="glass-orb glass-orb-2" />
        <span className="glass-orb glass-orb-3" />
        <span className="glass-orb glass-orb-4" />
      </div>

      {/* Top Bar Contract: 3 clean zones */}
      <header className="sticky top-0 z-20 w-full glass-chrome border-b border-white/70">
        <div className="w-full max-w-[1320px] mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
        <a
          href="#top"
          className="font-display font-bold text-lg tracking-tight text-[#141D17] whitespace-nowrap shrink-0"
        >
          Fieldledger
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#516056]">
          <a href="#modules" className="hover:text-[#141D17] transition-colors whitespace-nowrap shrink-0">
            Modules
          </a>
          <a href="#fields" className="hover:text-[#141D17] transition-colors whitespace-nowrap shrink-0">
            Field GIS
          </a>
          <a href="#traceability" className="hover:text-[#141D17] transition-colors whitespace-nowrap shrink-0">
            Traceability
          </a>
          <a href="#agtech" className="hover:text-[#141D17] transition-colors whitespace-nowrap shrink-0">
            Sensors
          </a>
        </nav>

        <button
          type="button"
          onClick={handleSignIn}
          disabled={busy}
          className="glass-btn-primary px-4 py-2 text-xs font-medium text-white rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          {busy ? 'Opening sign in...' : 'Sign in with Google'}
        </button>
        </div>
      </header>

      {/* Main Split Hero */}
      <main id="top" className="relative z-10 flex-1 w-full max-w-[1320px] mx-auto px-6 lg:px-10 py-10 lg:py-14 space-y-14">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 glass-panel rounded-2xl p-7 lg:p-8 flex flex-col justify-center">
            <h1 className="font-display font-semibold text-[#141D17] tracking-tight leading-[1.06] text-[clamp(2.25rem,4vw,3.5rem)] max-w-xl">
              Every field, herd, and harvest in one ledger.
            </h1>
            <p className="mt-5 text-[15px] leading-relaxed text-[#516056] max-w-md">
              Replace fragmented spreadsheets and paper logs with a single farm
              workspace connecting GIS field mapping, livestock health, input
              inventory, cost accounting, crew scheduling, and QR traceability.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={busy}
                className="glass-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white rounded-lg transition-all cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <span>{busy ? 'Connecting...' : 'Enter farm workspace'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#modules"
                className="text-sm font-medium text-[#141D17] underline underline-offset-4 decoration-[#CBD5CB] hover:decoration-[#1E5C3A] transition-colors whitespace-nowrap"
              >
                Explore core modules
              </a>
            </div>

            {error ? (
              <p className="mt-4 text-xs text-[#B42318]" role="alert">
                {error}
              </p>
            ) : null}

            <div className="mt-8 pt-5 border-t border-[#DCE3DC] flex flex-wrap items-center gap-2 text-xs text-[#516056]">
              <span>Cloud-synced records</span>
              <span aria-hidden="true">·</span>
              <span>Offline field caching</span>
              <span aria-hidden="true">·</span>
              <span>Audit-ready exports</span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative h-full min-h-[300px] lg:min-h-[420px] rounded-2xl overflow-hidden glass-panel p-1.5">
              <div className="relative w-full h-full rounded-xl overflow-hidden bg-gradient-to-br from-[#234330] to-[#132419]">
                <img
                  src={HERO_IMG}
                  alt="Aerial golden hour view of precision-agriculture fields and grain silos"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#101A13]/65 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 sm:right-auto px-4 py-3 rounded-xl bg-white/18 backdrop-blur-md border border-white/30 text-white shadow-lg">
                  <div className="text-sm font-medium">
                    Integrated Agricultural Operations
                  </div>
                  <div className="text-xs text-white/85 mt-0.5">
                    Crops · Livestock · Fleet · Financials · Labor · Compliance
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Proof / Capability Strip */}
        <section id="modules" className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <article id="fields" className="glass-card glass-card-interactive rounded-2xl overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-gradient-to-br from-[#2B4F37] to-[#1A3323] overflow-hidden">
              <img
                src={CROP_IMG}
                alt="Corn and wheat crop rows at sunrise"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 flex-1">
              <h2 className="font-display font-semibold text-base text-[#141D17]">
                01. Crop & Field Mapping
              </h2>
              <p className="mt-2 text-sm text-[#46574C] leading-relaxed">
                Interactive plot polygons with soil profiles, crop stages, NDVI
                health overlays, pest scouting, and harvest yield grades.
              </p>
            </div>
          </article>

          <article id="traceability" className="glass-card glass-card-interactive rounded-2xl overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-gradient-to-br from-[#2C4735] to-[#18291E] overflow-hidden">
              <img
                src={DAIRY_IMG}
                alt="Dairy cattle grazing on morning pasture"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 flex-1">
              <h2 className="font-display font-semibold text-base text-[#141D17]">
                02. Livestock & Traceability
              </h2>
              <p className="mt-2 text-sm text-[#46574C] leading-relaxed">
                RFID herd registry, vaccination schedules, breeding timelines,
                daily milk and egg output, plus scannable QR harvest lots.
              </p>
            </div>
          </article>

          <article id="agtech" className="glass-card glass-card-interactive rounded-2xl overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-gradient-to-br from-[#3C463B] to-[#1D241C] overflow-hidden">
              <img
                src={FLEET_IMG}
                alt="Modern farm tractor working parallel rows"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 flex-1">
              <h2 className="font-display font-semibold text-base text-[#141D17]">
                03. Fleet, Inputs & Sensors
              </h2>
              <p className="mt-2 text-sm text-[#46574C] leading-relaxed">
                Real-time input stock alerts, tractor hours and depreciation,
                cold storage temperatures, and soil moisture probe monitoring.
              </p>
            </div>
          </article>
        </section>

        {/* Bottom concise row */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="glass-card rounded-2xl p-5">
            <h3 className="text-sm font-semibold text-[#141D17]">
              Financial Accounting & CoP
            </h3>
            <p className="mt-1.5 text-xs text-[#46574C] leading-relaxed">
              Track seasonal income, buyer invoices, and operating expenses with
              computed cost of production per acre.
            </p>
          </div>
          <div className="glass-card rounded-2xl p-5">
            <h3 className="text-sm font-semibold text-[#141D17]">
              Labor & Work Orders
            </h3>
            <p className="mt-1.5 text-xs text-[#46574C] leading-relaxed">
              Assign field tasks, track completion, and calculate hourly or
              piece-rate crew wages automatically.
            </p>
          </div>
          <div className="glass-card rounded-2xl p-5">
            <h3 className="text-sm font-semibold text-[#141D17]">
              Compliance & Audits
            </h3>
            <p className="mt-1.5 text-xs text-[#46574C] leading-relaxed">
              Maintain audit-ready records for GlobalG.A.P., Organic, Fair
              Trade, and ESG water reporting.
            </p>
          </div>
        </section>
      </main>

      <footer className="relative z-10 w-full glass-chrome border-t border-white/70">
        <div className="w-full max-w-[1320px] mx-auto px-6 lg:px-10 py-5 flex items-center justify-between text-xs text-[#46574C]">
          <div className="flex items-center gap-2">
            <Sprout className="w-3.5 h-3.5 text-[#1E5C3A]" />
            <span>Fieldledger Farm Management System</span>
          </div>
          <span>Private owner-scoped workspace</span>
        </div>
      </footer>
    </div>
  );
}
