import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export async function seedSampleFarm(
  uid: string,
  email: string,
  displayName: string,
  hasProfile = false,
  hasContact = false
): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  try {
    // 1. User Profile (no PII) & Private Contact
    if (hasProfile) {
      batch.update(doc(db, 'users', uid), {
        sampleDataLoaded: true,
        updatedAt: now,
      });
    } else {
      batch.set(
        doc(db, 'users', uid),
        {
          ownerId: uid,
          displayName: (displayName || 'Farm Manager').slice(0, 100),
          farmName: 'Alder Creek Mixed Farm',
          region: 'Willamette Valley, OR',
          areaUnit: 'acres',
          currency: 'USD',
          sampleDataLoaded: true,
          createdAt: now,
          updatedAt: now,
        },
        { merge: false }
      );
    }

    if (!hasContact) {
      batch.set(
        doc(db, 'users', uid, 'private', 'contact'),
        {
          ownerId: uid,
          email: (email || '').slice(0, 160),
          phone: '+1 503-555-0148',
          createdAt: now,
          updatedAt: now,
        },
        { merge: false }
      );
    }

    // 2. Fields (5 contiguous GIS plots forming a realistic farm map in 800x440 viewBox)
    const fields = [
      {
        id: 'fld_north_wheat',
        name: 'North Ridge Block A',
        code: 'BLK-A',
        acreage: 84,
        soilType: 'Silt Loam',
        crop: 'Winter Wheat',
        variety: 'Stephens Soft White',
        stage: 'maturing',
        plantingDate: '2026-09-18',
        expectedHarvest: '2027-01-12',
        ndvi: 0.78,
        moisturePct: 58,
        polygonPoints: '40,36 300,28 318,170 52,182',
        irrigationType: 'Center Pivot',
        notes: 'Protein levels tracking above target; moisture probe holding steady.',
      },
      {
        id: 'fld_east_corn',
        name: 'East Terrace Block B',
        code: 'BLK-B',
        acreage: 72,
        soilType: 'Clay Loam',
        crop: 'Sweet Corn',
        variety: 'Pioneer P1197',
        stage: 'flowering',
        plantingDate: '2026-09-02',
        expectedHarvest: '2027-01-24',
        ndvi: 0.84,
        moisturePct: 41,
        polygonPoints: '316,28 560,40 546,184 334,172',
        irrigationType: 'Drip Lines',
        notes: 'Schedule irrigation pass before Friday heat spike.',
      },
      {
        id: 'fld_orchard_veg',
        name: 'Creek Bend Block C',
        code: 'BLK-C',
        acreage: 38,
        soilType: 'Alluvial Loam',
        crop: 'Organic Tomatoes',
        variety: 'Roma VF',
        stage: 'flowering',
        plantingDate: '2026-10-10',
        expectedHarvest: '2027-01-08',
        ndvi: 0.56,
        moisturePct: 33,
        polygonPoints: '576,42 758,56 742,216 562,190',
        irrigationType: 'Subsurface Drip',
        notes: 'Minor leaf spot noted along western edge; bio-fungicide applied.',
      },
      {
        id: 'fld_south_soy',
        name: 'South Flat Block D',
        code: 'BLK-D',
        acreage: 64,
        soilType: 'Sandy Loam',
        crop: 'Soybeans',
        variety: 'Asgrow AG26',
        stage: 'vegetative',
        plantingDate: '2026-11-04',
        expectedHarvest: '2027-03-10',
        ndvi: 0.72,
        moisturePct: 62,
        polygonPoints: '54,198 320,186 336,392 48,376',
        irrigationType: 'Lateral Move',
        notes: 'Uniform emergence following cover crop incorporation.',
      },
      {
        id: 'fld_pasture_e',
        name: 'Meadow Pasture Block E',
        code: 'PAS-E',
        acreage: 54,
        soilType: 'Peat Loam',
        crop: 'Ryegrass & Clover',
        variety: 'Perennial Mix',
        stage: 'vegetative',
        plantingDate: '2026-03-15',
        expectedHarvest: '2027-04-30',
        ndvi: 0.87,
        moisturePct: 68,
        polygonPoints: '338,188 548,200 562,388 352,394',
        irrigationType: 'Rainfed',
        notes: 'Rotational grazing paddock for milking herd.',
      },
    ];

    for (const f of fields) {
      batch.set(doc(db, 'fields', f.id), {
        ownerId: uid,
        name: f.name,
        code: f.code,
        acreage: f.acreage,
        soilType: f.soilType,
        crop: f.crop,
        variety: f.variety,
        stage: f.stage,
        plantingDate: f.plantingDate,
        expectedHarvest: f.expectedHarvest,
        ndvi: f.ndvi,
        moisturePct: f.moisturePct,
        polygonPoints: f.polygonPoints,
        irrigationType: f.irrigationType,
        notes: f.notes,
        createdAt: now,
        updatedAt: now,
      });
    }

    // 3. Scouting Logs (linked to fields)
    const scouting = [
      {
        id: 'sct_leafspot',
        fieldId: 'fld_orchard_veg',
        fieldName: 'Creek Bend Block C',
        date: '2026-12-18',
        issue: 'Early Blight Leaf Spot',
        severity: 'moderate',
        treatment: 'Copper hydroxide organic spray (1.2 L/ac)',
        efficacyPct: 78,
        status: 'treated',
      },
      {
        id: 'sct_aphids',
        fieldId: 'fld_east_corn',
        fieldName: 'East Terrace Block B',
        date: '2026-12-20',
        issue: 'Corn Leaf Aphid Cluster',
        severity: 'low',
        treatment: 'Monitoring beneficial ladybeetle activity',
        efficacyPct: 90,
        status: 'monitoring',
      },
    ];
    for (const s of scouting) {
      batch.set(doc(db, 'scoutingLogs', s.id), {
        ownerId: uid,
        fieldId: s.fieldId,
        fieldName: s.fieldName,
        date: s.date,
        issue: s.issue,
        severity: s.severity,
        treatment: s.treatment,
        efficacyPct: s.efficacyPct,
        status: s.status,
        createdAt: now,
        updatedAt: now,
      });
    }

    // 4. Harvest Records
    const harvests = [
      {
        id: 'hrv_wheat_1',
        fieldId: 'fld_north_wheat',
        fieldName: 'North Ridge Block A',
        crop: 'Winter Wheat',
        date: '2026-12-09',
        weightKg: 42800,
        grade: 'Grade A',
        storageLocation: 'Silo 1 — Grain',
        lotCode: 'LOT-26-WH01',
      },
      {
        id: 'hrv_tom_1',
        fieldId: 'fld_orchard_veg',
        fieldName: 'Creek Bend Block C',
        crop: 'Organic Tomatoes',
        date: '2026-12-21',
        weightKg: 6450,
        grade: 'Organic',
        storageLocation: 'Cold Room A',
        lotCode: 'LOT-26-TM04',
      },
    ];
    for (const h of harvests) {
      batch.set(doc(db, 'harvestRecords', h.id), {
        ownerId: uid,
        fieldId: h.fieldId,
        fieldName: h.fieldName,
        crop: h.crop,
        date: h.date,
        weightKg: h.weightKg,
        grade: h.grade,
        storageLocation: h.storageLocation,
        lotCode: h.lotCode,
        createdAt: now,
        updatedAt: now,
      });
    }

    // 5. Livestock (comprehensive multi-species dataset)
    for (const a of SAMPLE_ANIMALS) {
      batch.set(doc(db, 'livestock', a.id), {
        ownerId: uid,
        tagId: a.tagId,
        name: a.name,
        species: a.species,
        breed: a.breed,
        birthDate: a.birthDate,
        weightKg: a.weightKg,
        pedigree: a.pedigree,
        location: a.location,
        status: a.status,
        headCount: a.headCount,
        createdAt: now,
        updatedAt: now,
      });
    }

    // 6. Vet & Breeding & Production Logs
    for (const v of SAMPLE_VET_RECORDS) {
      batch.set(doc(db, 'vetRecords', v.id), {
        ownerId: uid,
        animalId: v.animalId,
        animalTag: v.animalTag,
        recordType: v.recordType,
        treatment: v.treatment,
        date: v.date,
        nextDueDate: v.nextDueDate,
        vetName: v.vetName,
        notes: v.notes,
        createdAt: now,
        updatedAt: now,
      });
    }
    for (const b of SAMPLE_BREEDING_LOGS) {
      batch.set(doc(db, 'breedingLogs', b.id), {
        ownerId: uid,
        animalId: b.animalId,
        animalTag: b.animalTag,
        eventType: b.eventType,
        eventDate: b.eventDate,
        sire: b.sire,
        expectedDueDate: b.expectedDueDate,
        status: b.status,
        notes: b.notes,
        createdAt: now,
        updatedAt: now,
      });
    }
    for (const p of SAMPLE_PRODUCTION_LOGS) {
      batch.set(doc(db, 'productionLogs', p.id), {
        ownerId: uid,
        category: p.category,
        date: p.date,
        quantity: p.quantity,
        unit: p.unit,
        animalGroup: p.animalGroup,
        animalId: p.animalId,
        animalTag: p.animalTag,
        cycleLabel: p.cycleLabel,
        session: p.session,
        unitPrice: p.unitPrice,
        totalValue: p.totalValue,
        notes: p.notes,
        createdAt: now,
        updatedAt: now,
      });
    }
    for (const s of SAMPLE_ANIMAL_SALES) {
      batch.set(doc(db, 'animalSales', s.id), {
        ownerId: uid,
        animalId: s.animalId,
        animalTag: s.animalTag,
        animalName: s.animalName,
        species: s.species,
        saleDate: s.saleDate,
        saleType: s.saleType,
        headSold: s.headSold,
        liveWeightKg: s.liveWeightKg,
        carcassWeightKg: s.carcassWeightKg,
        dressingPct: s.dressingPct,
        pricePerKg: s.pricePerKg,
        totalAmount: s.totalAmount,
        buyer: s.buyer,
        paymentStatus: s.paymentStatus,
        postedToLedger: s.postedToLedger,
        notes: s.notes,
        createdAt: now,
        updatedAt: now,
      });
    }
    for (const d of SAMPLE_DAILY_ANIMAL_LOGS) {
      batch.set(doc(db, 'dailyAnimalLogs', d.id), {
        ownerId: uid,
        animalId: d.animalId,
        animalTag: d.animalTag,
        date: d.date,
        operationType: d.operationType,
        session: d.session,
        itemName: d.itemName,
        quantity: d.quantity,
        unit: d.unit,
        unitCost: d.unitCost,
        operator: d.operator,
        notes: d.notes,
        createdAt: now,
        updatedAt: now,
      });
    }

    // 7. Inventory Items (comprehensive inputs)
    for (const i of SAMPLE_INVENTORY) {
      batch.set(doc(db, 'inventoryItems', i.id), {
        ownerId: uid,
        name: i.name,
        category: i.category,
        quantity: i.quantity,
        unit: i.unit,
        reorderPoint: i.reorderPoint,
        unitCost: i.unitCost,
        supplier: i.supplier,
        expirationDate: i.expirationDate,
        createdAt: now,
        updatedAt: now,
      });
    }

    // 8. Machinery & Fleet
    for (const m of SAMPLE_MACHINERY) {
      batch.set(doc(db, 'machinery', m.id), {
        ownerId: uid,
        name: m.name,
        type: m.type,
        model: m.model,
        status: m.status,
        operatingHours: m.operatingHours,
        fuelLitersPerHr: m.fuelLitersPerHr,
        lastServiceDate: m.lastServiceDate,
        nextServiceHours: m.nextServiceHours,
        purchaseValue: m.purchaseValue,
        currentValue: m.currentValue,
        createdAt: now,
        updatedAt: now,
      });
    }

    // 9. Storage Units
    for (const st of SAMPLE_STORAGE) {
      batch.set(doc(db, 'storageUnits', st.id), {
        ownerId: uid,
        name: st.name,
        type: st.type,
        capacity: st.capacity,
        currentLevel: st.currentLevel,
        unit: st.unit,
        temperatureC: st.temperatureC,
        targetTempC: st.targetTempC,
        contents: st.contents,
        expiryDate: st.expiryDate,
        status: st.status,
        createdAt: now,
        updatedAt: now,
      });
    }

    // 10. Financials
    const txs = [
      { id: 'tx_inc_milk', type: 'income', category: 'Dairy Sales', description: 'Weekly Grade-A Milk Contract', amount: 14800, date: '2026-12-12', counterparty: 'Cascade Creamery', status: 'paid', linkedModule: 'livestock' },
      { id: 'tx_inc_tom', type: 'income', category: 'Produce Sales', description: 'Organic Roma Batch Invoice #418', amount: 9650, date: '2026-12-21', counterparty: 'FreshMarket Co-op', status: 'pending', linkedModule: 'crops' },
      { id: 'tx_exp_seed', type: 'expense', category: 'Inputs & Seeds', description: 'Winter Wheat & Corn Seed Order', amount: 5420, date: '2026-11-28', counterparty: 'Cascadia Seeds', status: 'paid', linkedModule: 'inventory' },
      { id: 'tx_exp_fuel', type: 'expense', category: 'Fuel & Energy', description: 'Bulk Diesel Delivery', amount: 2890, date: '2026-12-15', counterparty: 'Pacific Fuel Co.', status: 'paid', linkedModule: 'machinery' },
      { id: 'tx_exp_labor', type: 'expense', category: 'Payroll', description: 'Harvest & Parlor Wages (Bi-weekly)', amount: 4160, date: '2026-12-19', counterparty: 'Field Crew', status: 'paid', linkedModule: 'labor' },
    ];
    for (const t of txs) {
      batch.set(doc(db, 'transactions', t.id), {
        ownerId: uid,
        type: t.type,
        category: t.category,
        description: t.description,
        amount: t.amount,
        date: t.date,
        counterparty: t.counterparty,
        status: t.status,
        linkedModule: t.linkedModule,
        createdAt: now,
        updatedAt: now,
      });
    }

    // 11. Work Orders & Labor Logs
    const tasks = [
      { id: 'tsk_irr_b', title: 'Irrigate East Terrace Block B', module: 'crops', targetRef: 'BLK-B', assignee: 'Samuel Osei', priority: 'high', dueDate: '2026-12-24', status: 'planned', estimatedHours: 3.5, notes: 'Moisture probe dropped to 41% before warm wind forecast.' },
      { id: 'tsk_svc_spr', title: 'Complete 600h Pump Service on Sprayer', module: 'machinery', targetRef: 'Hardi 3300', assignee: 'David Kowalski', priority: 'high', dueDate: '2026-12-25', status: 'in_progress', estimatedHours: 4, notes: 'Replace nozzle gaskets and calibrate boom flow.' },
      { id: 'tsk_vet_112', title: 'Follow-up Hoof Inspection for Bramble', module: 'livestock', targetRef: 'RFID-0112', assignee: 'Elena Ruiz', priority: 'medium', dueDate: '2026-12-27', status: 'planned', estimatedHours: 1.5, notes: 'Log gait recovery before releasing back to group.' },
      { id: 'tsk_aud_gap', title: 'Upload Spray Drift Log for GlobalG.A.P.', module: 'compliance', targetRef: 'BLK-C', assignee: 'Claire Bennett', priority: 'low', dueDate: '2026-12-29', status: 'completed', estimatedHours: 1, notes: 'Archived verified PDF calibration sheet.' },
    ];
    for (const tk of tasks) {
      batch.set(doc(db, 'tasks', tk.id), {
        ownerId: uid,
        title: tk.title,
        module: tk.module,
        targetRef: tk.targetRef,
        assignee: tk.assignee,
        priority: tk.priority,
        dueDate: tk.dueDate,
        status: tk.status,
        estimatedHours: tk.estimatedHours,
        notes: tk.notes,
        createdAt: now,
        updatedAt: now,
      });
    }

    batch.set(doc(db, 'laborLogs', 'lbr_1'), {
      ownerId: uid,
      workerName: 'Samuel Osei',
      role: 'Field Operator',
      date: '2026-12-21',
      hoursWorked: 8,
      hourlyRate: 24,
      pieceCount: 0,
      pieceRate: 0,
      unitLabel: 'hrs',
      totalPay: 192,
      taskTitle: 'Block C drip line pressure check',
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'laborLogs', 'lbr_2'), {
      ownerId: uid,
      workerName: 'Maya Patel',
      role: 'Harvest Crew',
      date: '2026-12-21',
      hoursWorked: 6,
      hourlyRate: 0,
      pieceCount: 410,
      pieceRate: 0.45,
      unitLabel: 'kg',
      totalPay: 184.5,
      taskTitle: 'Organic tomato picking — Block C',
      createdAt: now,
      updatedAt: now,
    });

    // 12. Traceability Lots & Compliance Logs
    batch.set(doc(db, 'traceabilityLots', 'lot_tm04'), {
      ownerId: uid,
      lotCode: 'LOT-26-TM04',
      crop: 'Organic Tomatoes',
      fieldName: 'Creek Bend Block C',
      harvestDate: '2026-12-21',
      weightKg: 6450,
      grade: 'Organic',
      treatmentSummary: 'Copper hydroxide OMRI-listed bio-fungicide (14-day PHI cleared)',
      buyer: 'FreshMarket Co-op',
      status: 'verified',
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'traceabilityLots', 'lot_wh01'), {
      ownerId: uid,
      lotCode: 'LOT-26-WH01',
      crop: 'Winter Wheat',
      fieldName: 'North Ridge Block A',
      harvestDate: '2026-12-09',
      weightKg: 42800,
      grade: 'Grade A',
      treatmentSummary: 'Zero post-harvest chemical applications; air-dried to 12.8% moisture',
      buyer: 'Willamette Grain Mill',
      status: 'shipped',
      createdAt: now,
      updatedAt: now,
    });

    const comps = [
      { id: 'cmp_gap_1', standard: 'GlobalG.A.P.', requirement: 'Annual water quality lab certificate for drip irrigation', category: 'Water Safety', dueDate: '2027-01-15', auditor: 'Pacific Ag Cert', status: 'in_review', evidenceNote: 'Sample #W-204 submitted Dec 18.' },
      { id: 'cmp_org_1', standard: 'Organic', requirement: '3-year synthetic input-free buffer zone map (Block C)', category: 'Buffer Zones', dueDate: '2027-02-01', auditor: 'Oregon Tilth', status: 'certified', evidenceNote: 'Verified against GIS boundaries.' },
      { id: 'cmp_esg_1', standard: 'ESG Water', requirement: 'Quarterly groundwater draw telemetry report', category: 'Sustainability', dueDate: '2027-01-10', auditor: 'Internal ESG Lead', status: 'pending', evidenceNote: 'Awaiting December flowmeter export.' },
    ];
    for (const c of comps) {
      batch.set(doc(db, 'complianceLogs', c.id), {
        ownerId: uid,
        standard: c.standard,
        requirement: c.requirement,
        category: c.category,
        dueDate: c.dueDate,
        auditor: c.auditor,
        status: c.status,
        evidenceNote: c.evidenceNote,
        createdAt: now,
        updatedAt: now,
      });
    }

    // 13. IoT Sensors
    const sensors = [
      { id: 'sns_soil_b', name: 'Soil Probe B-02 (30cm)', type: 'soil_moisture', location: 'East Terrace Block B', metricLabel: 'Moisture', value: 41, unit: '%', thresholdLow: 45, thresholdHigh: 75, batteryPct: 86, lastReadingAt: '2026-12-23 00:40', status: 'warning' },
      { id: 'sns_wx_main', name: 'Weather Station North', type: 'weather', location: 'North Ridge Block A', metricLabel: 'Air Temp', value: 16.8, unit: '°C', thresholdLow: 2, thresholdHigh: 34, batteryPct: 98, lastReadingAt: '2026-12-23 00:45', status: 'nominal' },
      { id: 'sns_cold_a', name: 'Cold Room A Thermal', type: 'cold_temp', location: 'Packhouse Cold Room A', metricLabel: 'Temp', value: 7.4, unit: '°C', thresholdLow: 2, thresholdHigh: 5.5, batteryPct: 92, lastReadingAt: '2026-12-23 00:42', status: 'alert' },
      { id: 'sns_iso_6r', name: 'ISOBUS Fuel & Speed', type: 'telematics', location: 'Deere 6R 155', metricLabel: 'Fuel Rate', value: 16.4, unit: 'L/hr', thresholdLow: 0, thresholdHigh: 28, batteryPct: 100, lastReadingAt: '2026-12-22 17:15', status: 'nominal' },
    ];
    for (const sn of sensors) {
      batch.set(doc(db, 'sensors', sn.id), {
        ownerId: uid,
        name: sn.name,
        type: sn.type,
        location: sn.location,
        metricLabel: sn.metricLabel,
        value: sn.value,
        unit: sn.unit,
        thresholdLow: sn.thresholdLow,
        thresholdHigh: sn.thresholdHigh,
        batteryPct: sn.batteryPct,
        lastReadingAt: sn.lastReadingAt,
        status: sn.status,
        createdAt: now,
        updatedAt: now,
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sample_farm_batch');
  }
}

export const SAMPLE_ANIMALS = [
  {
    id: 'ani_hol_104',
    tagId: 'RFID-0104',
    name: 'Clover',
    species: 'cattle' as const,
    breed: 'Holstein Friesian',
    birthDate: '2023-04-12',
    weightKg: 640,
    pedigree: 'Dam: Meadow 42 · Sire: Valley King',
    location: 'Meadow Pasture Block E',
    status: 'healthy' as const,
    headCount: 1,
  },
  {
    id: 'ani_hol_112',
    tagId: 'RFID-0112',
    name: 'Bramble',
    species: 'cattle' as const,
    breed: 'Holstein Friesian',
    birthDate: '2024-02-08',
    weightKg: 585,
    pedigree: 'Dam: Alder 19 · Sire: Summit Ridge',
    location: 'Meadow Pasture Block E',
    status: 'monitoring' as const,
    headCount: 1,
  },
  {
    id: 'ani_jer_118',
    tagId: 'RFID-0118',
    name: 'Rowan',
    species: 'cattle' as const,
    breed: 'Jersey',
    birthDate: '2023-09-21',
    weightKg: 445,
    pedigree: 'Dam: Willow 08 · Sire: Cedar Crest',
    location: 'Isolation Pen North',
    status: 'quarantine' as const,
    headCount: 1,
  },
  {
    id: 'ani_herd_dairy',
    tagId: 'HRD-DAIRY-A',
    name: 'Milking Herd Group A',
    species: 'cattle' as const,
    breed: 'Holstein & Jersey',
    birthDate: '2022-09-01',
    weightKg: 610,
    pedigree: 'Registered dairy milking string',
    location: 'Barn 1 / Pasture E',
    status: 'healthy' as const,
    headCount: 38,
  },
  {
    id: 'ani_herd_beef',
    tagId: 'HRD-BEEF-B',
    name: 'Angus Steer Group B',
    species: 'cattle' as const,
    breed: 'Black Angus',
    birthDate: '2025-03-14',
    weightKg: 468,
    pedigree: 'Grass-finished grower cohort',
    location: 'South Ridge Paddock 2',
    status: 'healthy' as const,
    headCount: 14,
  },
  {
    id: 'ani_shp_201',
    tagId: 'RFID-SH-201',
    name: 'Ewe #201',
    species: 'sheep' as const,
    breed: 'Suffolk',
    birthDate: '2023-03-04',
    weightKg: 78,
    pedigree: 'Dam: Oak 14 · Sire: Highlands 07',
    location: 'Lower Orchard Paddock',
    status: 'healthy' as const,
    headCount: 1,
  },
  {
    id: 'ani_flk_sheep',
    tagId: 'FLK-SHP-01',
    name: 'Breeding Ewe Flock',
    species: 'sheep' as const,
    breed: 'Suffolk & Dorper',
    birthDate: '2023-02-20',
    weightKg: 74,
    pedigree: 'Commercial lambing flock',
    location: 'Lower Orchard Paddock',
    status: 'healthy' as const,
    headCount: 26,
  },
  {
    id: 'ani_got_305',
    tagId: 'RFID-GT-305',
    name: 'Hazel',
    species: 'goat' as const,
    breed: 'French Alpine',
    birthDate: '2024-05-11',
    weightKg: 58,
    pedigree: 'Dam: Sage 11 · Sire: Ridgeback',
    location: 'East Browse Enclosure',
    status: 'dry' as const,
    headCount: 1,
  },
  {
    id: 'ani_swn_01',
    tagId: 'HRD-SWN-01',
    name: 'Heritage Sow Group',
    species: 'swine' as const,
    breed: 'Berkshire Cross',
    birthDate: '2024-08-03',
    weightKg: 192,
    pedigree: 'Pasture-raised breeding sows',
    location: 'Woodland Lot 3',
    status: 'healthy' as const,
    headCount: 8,
  },
  {
    id: 'ani_flock_layers',
    tagId: 'FLK-PLY-01',
    name: 'Pasture Layer Flock',
    species: 'poultry' as const,
    breed: 'ISA Brown',
    birthDate: '2025-11-15',
    weightKg: 2.1,
    pedigree: 'Certified organic pullets',
    location: 'Mobile Coop South',
    status: 'healthy' as const,
    headCount: 420,
  },
];

export const SAMPLE_VET_RECORDS = [
  {
    id: 'vet_104_vax',
    animalId: 'ani_hol_104',
    animalTag: 'RFID-0104',
    recordType: 'vaccination' as const,
    treatment: 'Clostridial 7-Way Booster',
    date: '2026-11-28',
    nextDueDate: '2027-05-28',
    vetName: 'Dr. Hannah Morales',
    notes: 'Zero adverse reaction; cleared for pasture rotation.',
  },
  {
    id: 'vet_112_chk',
    animalId: 'ani_hol_112',
    animalTag: 'RFID-0112',
    recordType: 'checkup' as const,
    treatment: 'Hoof trimming & temperature check',
    date: '2026-12-19',
    nextDueDate: '2027-01-05',
    vetName: 'Dr. Hannah Morales',
    notes: 'Slight limp on rear left hoof; recheck gait in two weeks.',
  },
  {
    id: 'vet_118_qur',
    animalId: 'ani_jer_118',
    animalTag: 'RFID-0118',
    recordType: 'quarantine' as const,
    treatment: 'Isolation protocol — respiratory observation',
    date: '2026-12-20',
    nextDueDate: '2027-01-03',
    vetName: 'Dr. Hannah Morales',
    notes: 'Elevated temp 39.8°C; isolated from milking string. Daily check required.',
  },
  {
    id: 'vet_dai_vax',
    animalId: 'ani_herd_dairy',
    animalTag: 'HRD-DAIRY-A',
    recordType: 'vaccination' as const,
    treatment: 'BVD / IBR Annual Herd Vaccine',
    date: '2026-12-02',
    nextDueDate: '2027-01-12',
    vetName: 'Dr. Peter Omondi',
    notes: 'Booster round scheduled for heifers entering parlor.',
  },
  {
    id: 'vet_shp_dwm',
    animalId: 'ani_flk_sheep',
    animalTag: 'FLK-SHP-01',
    recordType: 'deworming' as const,
    treatment: 'Oral Broad-Spectrum Anthelmintic',
    date: '2026-11-18',
    nextDueDate: '2026-12-30',
    vetName: 'Dr. Peter Omondi',
    notes: 'FAMACHA scoring completed; follow-up fecal egg count due.',
  },
  {
    id: 'vet_bef_dwm',
    animalId: 'ani_herd_beef',
    animalTag: 'HRD-BEEF-B',
    recordType: 'deworming' as const,
    treatment: 'Pour-On Ivermectin (Seasonal)',
    date: '2026-12-10',
    nextDueDate: '2027-03-10',
    vetName: 'Dr. Hannah Morales',
    notes: 'All 14 steers dosed by live weight.',
  },
  {
    id: 'vet_swn_trt',
    animalId: 'ani_swn_01',
    animalTag: 'HRD-SWN-01',
    recordType: 'treatment' as const,
    treatment: 'Iron & Vitamin E Pre-Farrowing Supplement',
    date: '2026-12-14',
    nextDueDate: '2027-01-14',
    vetName: 'Dr. Peter Omondi',
    notes: 'Supportive nutrition ahead of late-winter farrowing.',
  },
  {
    id: 'vet_ply_chk',
    animalId: 'ani_flock_layers',
    animalTag: 'FLK-PLY-01',
    recordType: 'checkup' as const,
    treatment: 'Avian Health & Biosecurity Inspection',
    date: '2026-12-05',
    nextDueDate: '2027-01-18',
    vetName: 'Dr. Hannah Morales',
    notes: 'Clean plumage, strong keel score, zero mite presence.',
  },
];

export const SAMPLE_BREEDING_LOGS = [
  {
    id: 'brd_104_ai',
    animalId: 'ani_hol_104',
    animalTag: 'RFID-0104',
    eventType: 'confirmed_pregnant' as const,
    eventDate: '2026-10-14',
    sire: 'Alder Creek Summit',
    expectedDueDate: '2027-04-28',
    status: 'monitoring' as const,
    notes: 'Ultrasound confirmed at day 60; transition to dry cow ration in Feb.',
  },
  {
    id: 'brd_112_heat',
    animalId: 'ani_hol_112',
    animalTag: 'RFID-0112',
    eventType: 'heat' as const,
    eventDate: '2026-12-21',
    sire: 'Pending selection',
    expectedDueDate: '',
    status: 'scheduled' as const,
    notes: 'Standing heat observed morning parlor; clear for AI once hoof heals.',
  },
  {
    id: 'brd_shp_201',
    animalId: 'ani_shp_201',
    animalTag: 'RFID-SH-201',
    eventType: 'confirmed_pregnant' as const,
    eventDate: '2026-09-25',
    sire: 'Highlands Ram 07',
    expectedDueDate: '2027-02-22',
    status: 'monitoring' as const,
    notes: 'Twin lambs detected on scan; add grain supplement 4 weeks pre-lambing.',
  },
  {
    id: 'brd_got_305',
    animalId: 'ani_got_305',
    animalTag: 'RFID-GT-305',
    eventType: 'insemination' as const,
    eventDate: '2026-11-12',
    sire: 'Alpine Starbuck',
    expectedDueDate: '2027-04-11',
    status: 'scheduled' as const,
    notes: 'Schedule ultrasound confirmation check for Jan 2027.',
  },
  {
    id: 'brd_swn_01',
    animalId: 'ani_swn_01',
    animalTag: 'HRD-SWN-01',
    eventType: 'farrowing' as const,
    eventDate: '2026-11-30',
    sire: 'Berkshire Boar 03',
    expectedDueDate: '2026-11-30',
    status: 'completed' as const,
    notes: '64 live piglets across 8 litters (8.0 avg weaned target).',
  },
];

export const SAMPLE_PRODUCTION_LOGS = [
  { id: 'prd_m1', category: 'milk' as const, date: '2026-12-16', quantity: 896, unit: 'L', animalGroup: 'Milking Herd Group A', animalId: 'ani_herd_dairy', animalTag: 'HRD-DAIRY-A', cycleLabel: '', session: 'full_day' as const, unitPrice: 0.62, totalValue: 555.52, notes: 'Cold morning; normal parlor flow' },
  { id: 'prd_m2', category: 'milk' as const, date: '2026-12-17', quantity: 904, unit: 'L', animalGroup: 'Milking Herd Group A', animalId: 'ani_herd_dairy', animalTag: 'HRD-DAIRY-A', cycleLabel: '', session: 'full_day' as const, unitPrice: 0.62, totalValue: 560.48, notes: 'Consistent butterfat 4.1%' },
  { id: 'prd_m3', category: 'milk' as const, date: '2026-12-18', quantity: 912, unit: 'L', animalGroup: 'Milking Herd Group A', animalId: 'ani_herd_dairy', animalTag: 'HRD-DAIRY-A', cycleLabel: '', session: 'full_day' as const, unitPrice: 0.62, totalValue: 565.44, notes: 'Morning + evening parlor total' },
  { id: 'prd_m4', category: 'milk' as const, date: '2026-12-19', quantity: 928, unit: 'L', animalGroup: 'Milking Herd Group A', animalId: 'ani_herd_dairy', animalTag: 'HRD-DAIRY-A', cycleLabel: '', session: 'full_day' as const, unitPrice: 0.62, totalValue: 575.36, notes: 'Fresh silage blend introduced' },
  { id: 'prd_m5', category: 'milk' as const, date: '2026-12-20', quantity: 938, unit: 'L', animalGroup: 'Milking Herd Group A', animalId: 'ani_herd_dairy', animalTag: 'HRD-DAIRY-A', cycleLabel: '', session: 'full_day' as const, unitPrice: 0.62, totalValue: 581.56, notes: 'Fresh clover paddock shift' },
  { id: 'prd_m6', category: 'milk' as const, date: '2026-12-21', quantity: 945, unit: 'L', animalGroup: 'Milking Herd Group A', animalId: 'ani_herd_dairy', animalTag: 'HRD-DAIRY-A', cycleLabel: '', session: 'full_day' as const, unitPrice: 0.62, totalValue: 585.9, notes: 'Low somatic cell count' },
  { id: 'prd_m7', category: 'milk' as const, date: '2026-12-22', quantity: 954, unit: 'L', animalGroup: 'Milking Herd Group A', animalId: 'ani_herd_dairy', animalTag: 'HRD-DAIRY-A', cycleLabel: '', session: 'full_day' as const, unitPrice: 0.62, totalValue: 591.48, notes: 'Peak yield week' },
  { id: 'prd_e1', category: 'eggs' as const, date: '2026-12-18', quantity: 356, unit: 'eggs', animalGroup: 'Pasture Layer Flock', animalId: '', animalTag: '', cycleLabel: '', session: 'full_day' as const, unitPrice: 0.28, totalValue: 99.68, notes: '84.8% laying rate' },
  { id: 'prd_e2', category: 'eggs' as const, date: '2026-12-19', quantity: 361, unit: 'eggs', animalGroup: 'Pasture Layer Flock', animalId: '', animalTag: '', cycleLabel: '', session: 'full_day' as const, unitPrice: 0.28, totalValue: 101.08, notes: '86.0% laying rate' },
  { id: 'prd_e3', category: 'eggs' as const, date: '2026-12-20', quantity: 364, unit: 'eggs', animalGroup: 'Pasture Layer Flock', animalId: '', animalTag: '', cycleLabel: '', session: 'full_day' as const, unitPrice: 0.28, totalValue: 101.92, notes: '86.7% laying rate' },
  { id: 'prd_e4', category: 'eggs' as const, date: '2026-12-21', quantity: 366, unit: 'eggs', animalGroup: 'Pasture Layer Flock', animalId: '', animalTag: '', cycleLabel: '', session: 'full_day' as const, unitPrice: 0.28, totalValue: 102.48, notes: '87.1% laying rate' },
  { id: 'prd_e5', category: 'eggs' as const, date: '2026-12-22', quantity: 368, unit: 'eggs', animalGroup: 'Pasture Layer Flock', animalId: '', animalTag: '', cycleLabel: '', session: 'full_day' as const, unitPrice: 0.28, totalValue: 103.04, notes: '87.6% laying rate' },
  { id: 'prd_w1', category: 'weight_gain' as const, date: '2026-12-15', quantity: 1.18, unit: 'kg/day', animalGroup: 'Angus Steer Group B', animalId: 'ani_herd_beef', animalTag: 'HRD-BEEF-B', cycleLabel: 'Q4 2026 Grower Phase', session: 'periodic' as const, unitPrice: 0, totalValue: 0, notes: '30-day average daily gain on hay + grain' },
  { id: 'prd_w2', category: 'weight_gain' as const, date: '2026-12-22', quantity: 1.24, unit: 'kg/day', animalGroup: 'Angus Steer Group B', animalId: 'ani_herd_beef', animalTag: 'HRD-BEEF-B', cycleLabel: 'Q4 2026 Finish Check', session: 'periodic' as const, unitPrice: 0, totalValue: 0, notes: 'Weigh-scale check across 14 head' },
  { id: 'prd_bf1', category: 'beef_meat' as const, date: '2026-12-18', quantity: 526, unit: 'kg', animalGroup: 'Angus Steer Group B', animalId: 'ani_herd_beef', animalTag: 'HRD-BEEF-B', cycleLabel: 'Q4 2026 Finish Batch', session: 'periodic' as const, unitPrice: 6.4, totalValue: 3366.4, notes: 'Dressed carcass yield from 2 finished steers (56.2% dressing)' },
  { id: 'prd_wl1', category: 'wool' as const, date: '2026-12-10', quantity: 98, unit: 'kg', animalGroup: 'Breeding Ewe Flock', animalId: 'ani_flk_sheep', animalTag: 'FLK-SHP-01', cycleLabel: 'December Shearing Cycle', session: 'periodic' as const, unitPrice: 4.15, totalValue: 406.7, notes: 'Clean graded fleece across 26 ewes' },
  { id: 'prd_mn1', category: 'manure' as const, date: '2026-12-20', quantity: 2400, unit: 'kg', animalGroup: 'Milking Herd Group A', animalId: 'ani_herd_dairy', animalTag: 'HRD-DAIRY-A', cycleLabel: 'Q4 Compost Harvest', session: 'periodic' as const, unitPrice: 0.08, totalValue: 192, notes: 'Aged barn bedding composted for North Pasture' },
];

export const SAMPLE_ANIMAL_SALES = [
  {
    id: 'sal_beef_q4',
    animalId: 'ani_herd_beef',
    animalTag: 'HRD-BEEF-B',
    animalName: 'Angus Steer Group B',
    species: 'cattle' as const,
    saleDate: '2026-12-18',
    saleType: 'carcass_meat' as const,
    headSold: 2,
    liveWeightKg: 936,
    carcassWeightKg: 526,
    dressingPct: 56.2,
    pricePerKg: 6.4,
    totalAmount: 3366.4,
    buyer: 'Valley Prime Abattoir',
    paymentStatus: 'paid' as const,
    postedToLedger: true,
    notes: '2 grass-finished Angus steers sold on hot carcass weight basis.',
  },
  {
    id: 'sal_lamb_q4',
    animalId: 'ani_flk_sheep',
    animalTag: 'FLK-SHP-01',
    animalName: 'Breeding Ewe Flock',
    species: 'sheep' as const,
    saleDate: '2026-12-21',
    saleType: 'offspring' as const,
    headSold: 4,
    liveWeightKg: 172,
    carcassWeightKg: 0,
    dressingPct: 0,
    pricePerKg: 4.85,
    totalAmount: 834.2,
    buyer: 'Highland Livestock Auction',
    paymentStatus: 'pending' as const,
    postedToLedger: false,
    notes: '4 weaned Suffolk-cross market lambs sold on live weight.',
  },
];

export const SAMPLE_DAILY_ANIMAL_LOGS = [
  // Clover (Holstein Friesian - High Yield)
  { id: 'dal_104_rat_1', animalId: 'ani_hol_104', animalTag: 'RFID-0104', date: '2026-12-20', operationType: 'ration_feeding' as const, session: 'morning' as const, itemName: 'High-Yield Dairy TMR + Alfalfa', quantity: 14, unit: 'kg', unitCost: 0.58, operator: 'Elena Ruiz', notes: '100% bunk intake; clean trough' },
  { id: 'dal_104_mlk_1', animalId: 'ani_hol_104', animalTag: 'RFID-0104', date: '2026-12-20', operationType: 'milking' as const, session: 'morning' as const, itemName: 'AM Parlor Milking', quantity: 17.5, unit: 'L', unitCost: 0, operator: 'Elena Ruiz', notes: 'Butterfat 4.2%, calm letdown' },
  { id: 'dal_104_mlk_2', animalId: 'ani_hol_104', animalTag: 'RFID-0104', date: '2026-12-20', operationType: 'milking' as const, session: 'evening' as const, itemName: 'PM Parlor Milking', quantity: 15.2, unit: 'L', unitCost: 0, operator: 'Samuel Osei', notes: 'Normal flow; iodine teat dip applied' },
  { id: 'dal_104_rat_2', animalId: 'ani_hol_104', animalTag: 'RFID-0104', date: '2026-12-21', operationType: 'ration_feeding' as const, session: 'morning' as const, itemName: 'High-Yield Dairy TMR + Alfalfa', quantity: 14.5, unit: 'kg', unitCost: 0.58, operator: 'Elena Ruiz', notes: 'Added 2 kg crushed barley top-dress' },
  { id: 'dal_104_wat_1', animalId: 'ani_hol_104', animalTag: 'RFID-0104', date: '2026-12-21', operationType: 'water_intake' as const, session: 'full_day' as const, itemName: 'Metered Clean Water', quantity: 84, unit: 'L', unitCost: 0, operator: 'Elena Ruiz', notes: 'Normal hydration rate for lactating cow' },
  { id: 'dal_104_mlk_3', animalId: 'ani_hol_104', animalTag: 'RFID-0104', date: '2026-12-21', operationType: 'milking' as const, session: 'full_day' as const, itemName: 'AM + PM Combined Yield', quantity: 33.4, unit: 'L', unitCost: 0, operator: 'Elena Ruiz', notes: 'Protein 3.4%, SCC 120k' },
  { id: 'dal_104_rat_3', animalId: 'ani_hol_104', animalTag: 'RFID-0104', date: '2026-12-22', operationType: 'ration_feeding' as const, session: 'morning' as const, itemName: 'High-Yield Dairy TMR + Corn Silage', quantity: 15, unit: 'kg', unitCost: 0.62, operator: 'Elena Ruiz', notes: 'Fresh silage batch; strong appetite' },
  { id: 'dal_104_sup_1', animalId: 'ani_hol_104', animalTag: 'RFID-0104', date: '2026-12-22', operationType: 'supplement' as const, session: 'midday' as const, itemName: 'Calcium & Selenium Mineral Premix', quantity: 0.25, unit: 'kg', unitCost: 4.8, operator: 'Elena Ruiz', notes: 'Mid-lactation mineral buffer' },
  { id: 'dal_104_mlk_4', animalId: 'ani_hol_104', animalTag: 'RFID-0104', date: '2026-12-22', operationType: 'milking' as const, session: 'full_day' as const, itemName: 'AM + PM Combined Yield', quantity: 34.1, unit: 'L', unitCost: 0, operator: 'Samuel Osei', notes: 'Peak lactation week' },
  { id: 'dal_104_grz_1', animalId: 'ani_hol_104', animalTag: 'RFID-0104', date: '2026-12-22', operationType: 'grazing_rotation' as const, session: 'midday' as const, itemName: 'Meadow Pasture Block E (Ryegrass)', quantity: 5, unit: 'hrs', unitCost: 0, operator: 'Samuel Osei', notes: 'Strip-grazed fresh clover break' },

  // Bramble (Holstein Friesian - Monitoring)
  { id: 'dal_112_rat_1', animalId: 'ani_hol_112', animalTag: 'RFID-0112', date: '2026-12-21', operationType: 'ration_feeding' as const, session: 'morning' as const, itemName: 'Balanced Dairy Ration + Hay', quantity: 12.5, unit: 'kg', unitCost: 0.56, operator: 'Elena Ruiz', notes: 'Left ~0.5 kg at trough edge' },
  { id: 'dal_112_mlk_1', animalId: 'ani_hol_112', animalTag: 'RFID-0112', date: '2026-12-21', operationType: 'milking' as const, session: 'full_day' as const, itemName: 'AM + PM Combined Yield', quantity: 26.8, unit: 'L', unitCost: 0, operator: 'Elena Ruiz', notes: 'Slight dip (-1.2 L) during hoof recovery' },
  { id: 'dal_112_chk_1', animalId: 'ani_hol_112', animalTag: 'RFID-0112', date: '2026-12-22', operationType: 'health_check' as const, session: 'morning' as const, itemName: 'Gait, Hoof & Temp Inspection', quantity: 38.6, unit: '°C', unitCost: 0, operator: 'Elena Ruiz', notes: 'Temp normal; mild rear-left hoof caution' },
  { id: 'dal_112_rat_2', animalId: 'ani_hol_112', animalTag: 'RFID-0112', date: '2026-12-22', operationType: 'ration_feeding' as const, session: 'evening' as const, itemName: 'Balanced Dairy Ration + Hay', quantity: 13, unit: 'kg', unitCost: 0.56, operator: 'Samuel Osei', notes: 'Clean consumption; rumination steady' },
  { id: 'dal_112_mlk_2', animalId: 'ani_hol_112', animalTag: 'RFID-0112', date: '2026-12-22', operationType: 'milking' as const, session: 'full_day' as const, itemName: 'AM + PM Combined Yield', quantity: 27.6, unit: 'L', unitCost: 0, operator: 'Samuel Osei', notes: 'Recovering steadily' },

  // Rowan (Jersey - Quarantine)
  { id: 'dal_118_rat_1', animalId: 'ani_jer_118', animalTag: 'RFID-0118', date: '2026-12-22', operationType: 'ration_feeding' as const, session: 'morning' as const, itemName: 'Soft Timothy Hay + Warm Mash', quantity: 9.5, unit: 'kg', unitCost: 0.64, operator: 'Elena Ruiz', notes: 'Supportive isolation ration' },
  { id: 'dal_118_chk_1', animalId: 'ani_jer_118', animalTag: 'RFID-0118', date: '2026-12-22', operationType: 'health_check' as const, session: 'morning' as const, itemName: 'Isolation Temp & Respiratory Check', quantity: 39.2, unit: '°C', unitCost: 0, operator: 'Dr. Hannah Morales', notes: 'Down from 39.8°C; keep isolated 48h more' },
  { id: 'dal_118_bed_1', animalId: 'ani_jer_118', animalTag: 'RFID-0118', date: '2026-12-22', operationType: 'cleaning_bedding' as const, session: 'midday' as const, itemName: 'Isolation Pen Disinfection & Straw', quantity: 1, unit: 'batch', unitCost: 14, operator: 'David Kowalski', notes: 'Deep dry wheat straw bed refreshed' },

  // Herd & Other Species
  { id: 'dal_dai_rat_1', animalId: 'ani_herd_dairy', animalTag: 'HRD-DAIRY-A', date: '2026-12-22', operationType: 'ration_feeding' as const, session: 'full_day' as const, itemName: 'Herd TMR Blend (Silage/Hay/Grain)', quantity: 530, unit: 'kg', unitCost: 0.48, operator: 'Samuel Osei', notes: '38 cows · ~13.9 kg DM/head' },
  { id: 'dal_dai_bed_1', animalId: 'ani_herd_dairy', animalTag: 'HRD-DAIRY-A', date: '2026-12-22', operationType: 'cleaning_bedding' as const, session: 'morning' as const, itemName: 'Parlor Washdown & Stall Scraping', quantity: 1, unit: 'batch', unitCost: 18, operator: 'Samuel Osei', notes: 'Pre- and post-milking lines sanitized' },
  { id: 'dal_got_bcs_1', animalId: 'ani_got_305', animalTag: 'RFID-GT-305', date: '2026-12-21', operationType: 'weight_bcs' as const, session: 'midday' as const, itemName: 'Dry Doe Body Condition Score', quantity: 3.2, unit: 'BCS', unitCost: 0, operator: 'Elena Ruiz', notes: 'Target dry condition ahead of kidding' },
  { id: 'dal_bef_rat_1', animalId: 'ani_herd_beef', animalTag: 'HRD-BEEF-B', date: '2026-12-22', operationType: 'ration_feeding' as const, session: 'morning' as const, itemName: 'Grass-Finish Hay + Rolled Oats', quantity: 140, unit: 'kg', unitCost: 0.42, operator: 'David Kowalski', notes: '14 steers · 10 kg/head supplemental feed' },
];

export async function seedSampleLivestock(
  uid: string,
  existingIds: {
    livestock: Set<string>;
    vetRecords: Set<string>;
    breedingLogs: Set<string>;
    productionLogs: Set<string>;
    animalSales: Set<string>;
    dailyAnimalLogs: Set<string>;
  }
): Promise<number> {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  let added = 0;

  try {
    for (const a of SAMPLE_ANIMALS) {
      if (existingIds.livestock.has(a.id)) continue;
      batch.set(doc(db, 'livestock', a.id), {
        ownerId: uid,
        tagId: a.tagId,
        name: a.name,
        species: a.species,
        breed: a.breed,
        birthDate: a.birthDate,
        weightKg: a.weightKg,
        pedigree: a.pedigree,
        location: a.location,
        status: a.status,
        headCount: a.headCount,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    for (const v of SAMPLE_VET_RECORDS) {
      if (existingIds.vetRecords.has(v.id)) continue;
      batch.set(doc(db, 'vetRecords', v.id), {
        ownerId: uid,
        animalId: v.animalId,
        animalTag: v.animalTag,
        recordType: v.recordType,
        treatment: v.treatment,
        date: v.date,
        nextDueDate: v.nextDueDate,
        vetName: v.vetName,
        notes: v.notes,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    for (const b of SAMPLE_BREEDING_LOGS) {
      if (existingIds.breedingLogs.has(b.id)) continue;
      batch.set(doc(db, 'breedingLogs', b.id), {
        ownerId: uid,
        animalId: b.animalId,
        animalTag: b.animalTag,
        eventType: b.eventType,
        eventDate: b.eventDate,
        sire: b.sire,
        expectedDueDate: b.expectedDueDate,
        status: b.status,
        notes: b.notes,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    for (const p of SAMPLE_PRODUCTION_LOGS) {
      if (existingIds.productionLogs.has(p.id)) continue;
      batch.set(doc(db, 'productionLogs', p.id), {
        ownerId: uid,
        category: p.category,
        date: p.date,
        quantity: p.quantity,
        unit: p.unit,
        animalGroup: p.animalGroup,
        animalId: p.animalId,
        animalTag: p.animalTag,
        cycleLabel: p.cycleLabel,
        session: p.session,
        unitPrice: p.unitPrice,
        totalValue: p.totalValue,
        notes: p.notes,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    for (const s of SAMPLE_ANIMAL_SALES) {
      if (existingIds.animalSales.has(s.id)) continue;
      batch.set(doc(db, 'animalSales', s.id), {
        ownerId: uid,
        animalId: s.animalId,
        animalTag: s.animalTag,
        animalName: s.animalName,
        species: s.species,
        saleDate: s.saleDate,
        saleType: s.saleType,
        headSold: s.headSold,
        liveWeightKg: s.liveWeightKg,
        carcassWeightKg: s.carcassWeightKg,
        dressingPct: s.dressingPct,
        pricePerKg: s.pricePerKg,
        totalAmount: s.totalAmount,
        buyer: s.buyer,
        paymentStatus: s.paymentStatus,
        postedToLedger: s.postedToLedger,
        notes: s.notes,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    for (const d of SAMPLE_DAILY_ANIMAL_LOGS) {
      if (existingIds.dailyAnimalLogs.has(d.id)) continue;
      batch.set(doc(db, 'dailyAnimalLogs', d.id), {
        ownerId: uid,
        animalId: d.animalId,
        animalTag: d.animalTag,
        date: d.date,
        operationType: d.operationType,
        session: d.session,
        itemName: d.itemName,
        quantity: d.quantity,
        unit: d.unit,
        unitCost: d.unitCost,
        operator: d.operator,
        notes: d.notes,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    if (added > 0) {
      await batch.commit();
    }
    return added;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sample_livestock_batch');
  }
}

export const SAMPLE_INVENTORY = [
  { id: 'inv_fert_npk', name: 'NPK 17-17-17 Granular', category: 'fertilizer' as const, quantity: 420, unit: 'kg', reorderPoint: 600, unitCost: 1.45, supplier: 'Valley Agri Supply', expirationDate: '2027-10-01' },
  { id: 'inv_fert_urea', name: 'Urea 46% Nitrogen Prills', category: 'fertilizer' as const, quantity: 1250, unit: 'kg', reorderPoint: 500, unitCost: 1.12, supplier: 'Valley Agri Supply', expirationDate: '2028-03-15' },
  { id: 'inv_seed_corn', name: 'Hybrid Corn Seed P1197', category: 'seed' as const, quantity: 18, unit: 'bags', reorderPoint: 10, unitCost: 185, supplier: 'Cascadia Seeds', expirationDate: '2027-06-30' },
  { id: 'inv_seed_wheat', name: 'Winter Wheat Seed (Certified)', category: 'seed' as const, quantity: 8, unit: 'bags', reorderPoint: 12, unitCost: 92, supplier: 'Willamette Seed Co.', expirationDate: '2027-08-20' },
  { id: 'inv_pest_copper', name: 'Copper Hydroxide OMRI Fungicide', category: 'pesticide' as const, quantity: 26, unit: 'L', reorderPoint: 20, unitCost: 28.5, supplier: 'BioCrop Inputs', expirationDate: '2027-01-28' },
  { id: 'inv_pest_neem', name: 'Cold-Pressed Neem Bio-Insecticide', category: 'pesticide' as const, quantity: 14, unit: 'L', reorderPoint: 15, unitCost: 34, supplier: 'BioCrop Inputs', expirationDate: '2027-05-12' },
  { id: 'inv_feed_dairy', name: 'Organic Dairy Ration', category: 'feed' as const, quantity: 1150, unit: 'kg', reorderPoint: 1500, unitCost: 0.72, supplier: 'Green Pastures Mill', expirationDate: '2027-02-05' },
  { id: 'inv_fuel_diesel', name: 'Off-Road Ultra Diesel', category: 'fuel' as const, quantity: 2450, unit: 'L', reorderPoint: 800, unitCost: 1.18, supplier: 'Pacific Fuel Co.', expirationDate: '2027-12-31' },
];

export const SAMPLE_MACHINERY = [
  { id: 'mch_tractor_1', name: 'Primary Row-Crop Tractor', type: 'tractor' as const, model: 'Deere 6R 155', status: 'operational' as const, operatingHours: 1482, fuelLitersPerHr: 16.4, lastServiceDate: '2026-10-22', nextServiceHours: 1500, purchaseValue: 142000, currentValue: 114500 },
  { id: 'mch_sprayer_1', name: 'Precision Boom Sprayer', type: 'sprayer' as const, model: 'Hardi Commander 3300', status: 'maintenance' as const, operatingHours: 612, fuelLitersPerHr: 8.2, lastServiceDate: '2026-09-10', nextServiceHours: 600, purchaseValue: 54000, currentValue: 41200 },
  { id: 'mch_harvester_1', name: 'Grain Combine Harvester', type: 'harvester' as const, model: 'Claas Lexion 670', status: 'parked' as const, operatingHours: 940, fuelLitersPerHr: 32.5, lastServiceDate: '2026-11-12', nextServiceHours: 1100, purchaseValue: 318000, currentValue: 238000 },
  { id: 'mch_planter_1', name: '12-Row Precision Planter', type: 'planter' as const, model: 'Kinze 3500 Twin-Line', status: 'operational' as const, operatingHours: 388, fuelLitersPerHr: 11.8, lastServiceDate: '2026-10-05', nextServiceHours: 500, purchaseValue: 68500, currentValue: 55200 },
  { id: 'mch_util_1', name: 'Farm Utility Loader', type: 'utility' as const, model: 'Kubota M6S-111', status: 'operational' as const, operatingHours: 2110, fuelLitersPerHr: 9.4, lastServiceDate: '2026-12-01', nextServiceHours: 2250, purchaseValue: 74000, currentValue: 46800 },
];

export const SAMPLE_STORAGE = [
  { id: 'sto_silo_1', name: 'Silo 1 — Grain', type: 'silo' as const, capacity: 60000, currentLevel: 42800, unit: 'kg', temperatureC: 14.2, targetTempC: 15.0, contents: 'Winter Wheat (Grade A)', expiryDate: '2027-09-30', status: 'nominal' as const },
  { id: 'sto_silo_2', name: 'Silo 2 — Feed Corn', type: 'silo' as const, capacity: 45000, currentLevel: 39200, unit: 'kg', temperatureC: 16.4, targetTempC: 15.0, contents: 'Shelled Corn & Barley', expiryDate: '2027-07-15', status: 'warning' as const },
  { id: 'sto_cold_a', name: 'Cold Room A', type: 'cold_storage' as const, capacity: 12000, currentLevel: 6450, unit: 'kg', temperatureC: 7.4, targetTempC: 4.5, contents: 'Organic Roma Tomatoes', expiryDate: '2027-01-04', status: 'alert' as const },
  { id: 'sto_wh_inputs', name: 'Input Warehouse Bay 2', type: 'warehouse' as const, capacity: 20000, currentLevel: 11400, unit: 'kg', temperatureC: 18.0, targetTempC: 18.0, contents: 'Seed, Fertilizer & Dry Ration', expiryDate: '2027-10-01', status: 'nominal' as const },
];

export async function seedSampleResources(
  uid: string,
  existingIds: {
    inventoryItems: Set<string>;
    machinery: Set<string>;
    storageUnits: Set<string>;
  }
): Promise<number> {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  let added = 0;

  try {
    for (const i of SAMPLE_INVENTORY) {
      if (existingIds.inventoryItems.has(i.id)) continue;
      batch.set(doc(db, 'inventoryItems', i.id), {
        ownerId: uid,
        name: i.name,
        category: i.category,
        quantity: i.quantity,
        unit: i.unit,
        reorderPoint: i.reorderPoint,
        unitCost: i.unitCost,
        supplier: i.supplier,
        expirationDate: i.expirationDate,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    for (const m of SAMPLE_MACHINERY) {
      if (existingIds.machinery.has(m.id)) continue;
      batch.set(doc(db, 'machinery', m.id), {
        ownerId: uid,
        name: m.name,
        type: m.type,
        model: m.model,
        status: m.status,
        operatingHours: m.operatingHours,
        fuelLitersPerHr: m.fuelLitersPerHr,
        lastServiceDate: m.lastServiceDate,
        nextServiceHours: m.nextServiceHours,
        purchaseValue: m.purchaseValue,
        currentValue: m.currentValue,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    for (const st of SAMPLE_STORAGE) {
      if (existingIds.storageUnits.has(st.id)) continue;
      batch.set(doc(db, 'storageUnits', st.id), {
        ownerId: uid,
        name: st.name,
        type: st.type,
        capacity: st.capacity,
        currentLevel: st.currentLevel,
        unit: st.unit,
        temperatureC: st.temperatureC,
        targetTempC: st.targetTempC,
        contents: st.contents,
        expiryDate: st.expiryDate,
        status: st.status,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    if (added > 0) {
      await batch.commit();
    }
    return added;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sample_resources_batch');
  }
}

export const SAMPLE_TRANSACTIONS = [
  // Multi-month commercial revenue (Crops & Livestock)
  {
    id: 'tx_fin_milk_oct',
    type: 'income' as const,
    category: 'Dairy Sales',
    description: 'October Grade-A Milk Contract Settlement',
    amount: 26400,
    date: '2026-10-28',
    counterparty: 'Cascade Creamery',
    status: 'paid' as const,
    linkedModule: 'livestock' as const,
  },
  {
    id: 'tx_fin_milk_nov',
    type: 'income' as const,
    category: 'Dairy Sales',
    description: 'November Grade-A Milk Contract Settlement',
    amount: 28150,
    date: '2026-11-26',
    counterparty: 'Cascade Creamery',
    status: 'paid' as const,
    linkedModule: 'livestock' as const,
  },
  {
    id: 'tx_fin_wheat_nov',
    type: 'income' as const,
    category: 'Grain & Cereal Sales',
    description: 'Winter Wheat Delivery — Lot LOT-26-WH01',
    amount: 19680,
    date: '2026-11-18',
    counterparty: 'Willamette Grain Mill',
    status: 'paid' as const,
    linkedModule: 'crops' as const,
  },
  {
    id: 'tx_fin_eggs_dec',
    type: 'income' as const,
    category: 'Egg & Poultry Sales',
    description: 'Pasture-Raised Organic Eggs — Retail Batch #88',
    amount: 4920,
    date: '2026-12-08',
    counterparty: 'FreshMarket Co-op',
    status: 'paid' as const,
    linkedModule: 'livestock' as const,
  },
  {
    id: 'tx_fin_beef_ar',
    type: 'income' as const,
    category: 'Livestock & Meat Sales',
    description: 'Angus Steer Contract Balance — Invoice #502',
    amount: 11400,
    date: '2026-11-04',
    counterparty: 'Valley Provisions',
    status: 'overdue' as const,
    linkedModule: 'livestock' as const,
  },
  {
    id: 'tx_fin_corn_ar',
    type: 'income' as const,
    category: 'Produce Sales',
    description: 'Sweet Corn Processing Contract — Invoice #519',
    amount: 8250,
    date: '2026-12-16',
    counterparty: 'Pacific Foods Co-op',
    status: 'pending' as const,
    linkedModule: 'crops' as const,
  },
  // Multi-month commercial operating expenses across all 6 modules
  {
    id: 'tx_fin_fert_sep',
    type: 'expense' as const,
    category: 'Fertilizer & Crop Care',
    description: 'Autumn Soil Amendments & NPK Bulk Load',
    amount: 7850,
    date: '2026-09-22',
    counterparty: 'Valley Agri Supply',
    status: 'paid' as const,
    linkedModule: 'crops' as const,
  },
  {
    id: 'tx_fin_feed_oct',
    type: 'expense' as const,
    category: 'Feed & Supplements',
    description: 'Monthly Dairy TMR, Alfalfa & Mineral Premix',
    amount: 9420,
    date: '2026-10-14',
    counterparty: 'Green Pastures Mill',
    status: 'paid' as const,
    linkedModule: 'livestock' as const,
  },
  {
    id: 'tx_fin_vet_nov',
    type: 'expense' as const,
    category: 'Veterinary & Health',
    description: 'Annual Herd BVD/IBR Vaccinations & Hoof Checks',
    amount: 2180,
    date: '2026-11-29',
    counterparty: 'Willamette Vet Clinic',
    status: 'paid' as const,
    linkedModule: 'livestock' as const,
  },
  {
    id: 'tx_fin_inv_ap',
    type: 'expense' as const,
    category: 'Inputs & Seeds',
    description: 'Organic Fungicide & Corn Seed Restock PO #311',
    amount: 4680,
    date: '2026-11-10',
    counterparty: 'BioCrop Inputs',
    status: 'overdue' as const,
    linkedModule: 'inventory' as const,
  },
  {
    id: 'tx_fin_mch_svc',
    type: 'expense' as const,
    category: 'Repairs & Maintenance',
    description: 'Sprayer Pump Overhaul & Tractor 1500h Filter Kit',
    amount: 3340,
    date: '2026-12-03',
    counterparty: 'Cascade Implement Service',
    status: 'pending' as const,
    linkedModule: 'machinery' as const,
  },
  {
    id: 'tx_fin_pay_nov',
    type: 'expense' as const,
    category: 'Payroll & Wages',
    description: 'November Full-Time Field & Parlor Payroll',
    amount: 10850,
    date: '2026-11-30',
    counterparty: 'Farm Crew Payroll',
    status: 'paid' as const,
    linkedModule: 'labor' as const,
  },
  {
    id: 'tx_fin_cold_dec',
    type: 'expense' as const,
    category: 'Storage & Cold Chain',
    description: 'Silo Aeration & Cold Room Refrigeration Power',
    amount: 1840,
    date: '2026-12-11',
    counterparty: 'Pacific Grid Electric',
    status: 'paid' as const,
    linkedModule: 'inventory' as const,
  },
  {
    id: 'tx_fin_comp_dec',
    type: 'expense' as const,
    category: 'Compliance & Audits',
    description: 'GlobalG.A.P. Annual Renewal & Water Lab Testing',
    amount: 1650,
    date: '2026-12-14',
    counterparty: 'Pacific Ag Cert',
    status: 'pending' as const,
    linkedModule: 'general' as const,
  },
];

export const SAMPLE_BUDGETS = [
  {
    id: 'bgt_crops_rev_26',
    period: '2026',
    module: 'crops' as const,
    category: 'Crop & Produce Sales',
    budgetType: 'income' as const,
    plannedAmount: 48000,
    notes: 'Combined winter wheat, sweet corn, and organic tomato revenue target.',
  },
  {
    id: 'bgt_liv_rev_26',
    period: '2026',
    module: 'livestock' as const,
    category: 'Dairy, Eggs & Livestock Sales',
    budgetType: 'income' as const,
    plannedAmount: 82000,
    notes: 'Weekly Grade-A milk contracts plus layer eggs and beef steer sales.',
  },
  {
    id: 'bgt_crops_exp_26',
    period: '2026',
    module: 'crops' as const,
    category: 'Fertilizer & Crop Care',
    budgetType: 'expense' as const,
    plannedAmount: 14500,
    notes: 'Seasonal agronomic treatments, lime, and soil amendments.',
  },
  {
    id: 'bgt_liv_exp_26',
    period: '2026',
    module: 'livestock' as const,
    category: 'Feed, Ration & Vet Care',
    budgetType: 'expense' as const,
    plannedAmount: 18500,
    notes: 'Dairy TMR, hay/silage purchases, mineral premixes, and veterinary fees.',
  },
  {
    id: 'bgt_inv_exp_26',
    period: '2026',
    module: 'inventory' as const,
    category: 'Input Restocks & Cold Chain',
    budgetType: 'expense' as const,
    plannedAmount: 16000,
    notes: 'Bulk seeds, warehouse inputs, grain aeration, and packhouse refrigeration.',
  },
  {
    id: 'bgt_mch_exp_26',
    period: '2026',
    module: 'machinery' as const,
    category: 'Fuel, Service & Depreciation',
    budgetType: 'expense' as const,
    plannedAmount: 12000,
    notes: 'Off-road diesel, scheduled preventive maintenance, and asset wear.',
  },
  {
    id: 'bgt_lab_exp_26',
    period: '2026',
    module: 'labor' as const,
    category: 'Payroll & Wages',
    budgetType: 'expense' as const,
    plannedAmount: 22000,
    notes: 'Full-time crew salaries, parlor shifts, and seasonal harvest piece-rate pay.',
  },
  {
    id: 'bgt_gen_exp_26',
    period: '2026',
    module: 'general' as const,
    category: 'Compliance, Insurance & Overhead',
    budgetType: 'expense' as const,
    plannedAmount: 5500,
    notes: 'GlobalG.A.P., organic certification audits, and water lab testing.',
  },
];

export async function seedSampleFinancials(
  uid: string,
  existingIds: {
    transactions: Set<string>;
    budgets: Set<string>;
  }
): Promise<number> {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  let added = 0;

  try {
    for (const t of SAMPLE_TRANSACTIONS) {
      if (existingIds.transactions.has(t.id)) continue;
      batch.set(doc(db, 'transactions', t.id), {
        ownerId: uid,
        type: t.type,
        category: t.category,
        description: t.description,
        amount: t.amount,
        date: t.date,
        counterparty: t.counterparty,
        status: t.status,
        linkedModule: t.linkedModule,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    for (const b of SAMPLE_BUDGETS) {
      if (existingIds.budgets.has(b.id)) continue;
      batch.set(doc(db, 'budgets', b.id), {
        ownerId: uid,
        period: b.period,
        module: b.module,
        category: b.category,
        budgetType: b.budgetType,
        plannedAmount: b.plannedAmount,
        notes: b.notes,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    if (added > 0) {
      await batch.commit();
    }
    return added;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sample_financials_batch');
  }
}

export const SAMPLE_WORKERS = [
  {
    id: 'wrk_samuel',
    employeeCode: 'EMP-001',
    fullName: 'Samuel Osei',
    role: 'Lead Field Operator',
    department: 'crops' as const,
    employmentType: 'full_time' as const,
    status: 'active' as const,
    hireDate: '2023-03-14',
    payFrequency: 'monthly' as const,
    hourlyRate: 24,
    baseSalary: 3200,
    pieceRateDefault: 0,
    overtimeMultiplier: 1.5,
    annualLeaveEntitlement: 21,
    sickLeaveEntitlement: 10,
    paymentMethod: 'bank_transfer' as const,
    paymentAccountRef: 'Bank ••••4821',
    phone: '+1 503-555-0191',
    emergencyContact: 'Grace Osei (+1 503-555-0192)',
    certifications: 'Private Pesticide Applicator, First Aid',
    notes: 'Leads irrigation scheduling and precision planting passes.',
  },
  {
    id: 'wrk_elena',
    employeeCode: 'EMP-002',
    fullName: 'Elena Ruiz',
    role: 'Dairy & Herd Supervisor',
    department: 'livestock' as const,
    employmentType: 'full_time' as const,
    status: 'active' as const,
    hireDate: '2022-09-01',
    payFrequency: 'monthly' as const,
    hourlyRate: 26,
    baseSalary: 3650,
    pieceRateDefault: 0,
    overtimeMultiplier: 1.5,
    annualLeaveEntitlement: 24,
    sickLeaveEntitlement: 10,
    paymentMethod: 'bank_transfer' as const,
    paymentAccountRef: 'Bank ••••7304',
    phone: '+1 503-555-0164',
    emergencyContact: 'Mateo Ruiz (+1 503-555-0165)',
    certifications: 'Dairy Biosecurity, AI Technician, CPR',
    notes: 'Oversees morning/evening parlor ops, daily rations, and vet rounds.',
  },
  {
    id: 'wrk_david',
    employeeCode: 'EMP-003',
    fullName: 'David Kowalski',
    role: 'Fleet & Maintenance Tech',
    department: 'machinery' as const,
    employmentType: 'full_time' as const,
    status: 'active' as const,
    hireDate: '2024-01-15',
    payFrequency: 'biweekly' as const,
    hourlyRate: 28,
    baseSalary: 0,
    pieceRateDefault: 0,
    overtimeMultiplier: 1.5,
    annualLeaveEntitlement: 21,
    sickLeaveEntitlement: 10,
    paymentMethod: 'bank_transfer' as const,
    paymentAccountRef: 'Bank ••••2159',
    phone: '+1 503-555-0142',
    emergencyContact: 'Anna Kowalski (+1 503-555-0143)',
    certifications: 'CDL Class A, Hydraulics & Welding',
    notes: 'Responsible for tractor service intervals, sprayer calibration, and cold room.',
  },
  {
    id: 'wrk_maya',
    employeeCode: 'EMP-004',
    fullName: 'Maya Patel',
    role: 'Seasonal Harvest Lead',
    department: 'crops' as const,
    employmentType: 'seasonal' as const,
    status: 'active' as const,
    hireDate: '2026-08-20',
    payFrequency: 'biweekly' as const,
    hourlyRate: 18,
    baseSalary: 0,
    pieceRateDefault: 0.45,
    overtimeMultiplier: 1.5,
    annualLeaveEntitlement: 12,
    sickLeaveEntitlement: 5,
    paymentMethod: 'mobile_money' as const,
    paymentAccountRef: 'Mobile ••••8832',
    phone: '+1 503-555-0177',
    emergencyContact: 'Raj Patel (+1 503-555-0178)',
    certifications: 'Food Safety Handler (GlobalG.A.P.)',
    notes: 'Paid piece-rate during tomato harvest plus hourly packhouse grading.',
  },
  {
    id: 'wrk_claire',
    employeeCode: 'EMP-005',
    fullName: 'Claire Bennett',
    role: 'QA & Compliance Officer',
    department: 'compliance' as const,
    employmentType: 'part_time' as const,
    status: 'on_leave' as const,
    hireDate: '2023-06-12',
    payFrequency: 'monthly' as const,
    hourlyRate: 30,
    baseSalary: 2100,
    pieceRateDefault: 0,
    overtimeMultiplier: 1.5,
    annualLeaveEntitlement: 15,
    sickLeaveEntitlement: 8,
    paymentMethod: 'bank_transfer' as const,
    paymentAccountRef: 'Bank ••••6610',
    phone: '+1 503-555-0130',
    emergencyContact: 'Noah Bennett (+1 503-555-0131)',
    certifications: 'Internal GlobalG.A.P. Auditor, Organic Inspector',
    notes: 'Manages lot traceability audits, water safety labs, and ESG documentation.',
  },
  {
    id: 'wrk_tom',
    employeeCode: 'EMP-006',
    fullName: 'Thomas Mutua',
    role: 'Relief Milker & Pasture Hand',
    department: 'livestock' as const,
    employmentType: 'contractor' as const,
    status: 'active' as const,
    hireDate: '2026-04-02',
    payFrequency: 'weekly' as const,
    hourlyRate: 21,
    baseSalary: 0,
    pieceRateDefault: 0,
    overtimeMultiplier: 1.5,
    annualLeaveEntitlement: 0,
    sickLeaveEntitlement: 0,
    paymentMethod: 'mobile_money' as const,
    paymentAccountRef: 'Mobile ••••5509',
    phone: '+1 503-555-0156',
    emergencyContact: 'Lucy Mutua (+1 503-555-0157)',
    certifications: 'Animal Welfare Handling',
    notes: 'Weekend milking cover and rotational fencing support.',
  },
];

export const SAMPLE_LEAVE_REQUESTS = [
  {
    id: 'lv_claire_ann',
    workerId: 'wrk_claire',
    workerName: 'Claire Bennett',
    leaveType: 'annual' as const,
    startDate: '2026-12-21',
    endDate: '2026-12-28',
    daysCount: 5,
    paidLeave: true,
    reason: 'Scheduled year-end family travel.',
    status: 'approved' as const,
    approvedBy: 'Farm Manager',
    notes: 'Audit PDFs uploaded prior to departure.',
  },
  {
    id: 'lv_samuel_ann',
    workerId: 'wrk_samuel',
    workerName: 'Samuel Osei',
    leaveType: 'annual' as const,
    startDate: '2027-01-04',
    endDate: '2027-01-08',
    daysCount: 5,
    paidLeave: true,
    reason: 'Post-harvest rest week.',
    status: 'pending' as const,
    approvedBy: '',
    notes: 'Confirm Thomas or David can cover Block B irrigation.',
  },
  {
    id: 'lv_maya_sick',
    workerId: 'wrk_maya',
    workerName: 'Maya Patel',
    leaveType: 'sick' as const,
    startDate: '2026-12-10',
    endDate: '2026-12-11',
    daysCount: 2,
    paidLeave: true,
    reason: 'Seasonal flu recovery.',
    status: 'approved' as const,
    approvedBy: 'Elena Ruiz',
    notes: 'Cleared to return to packhouse.',
  },
  {
    id: 'lv_david_comp',
    workerId: 'wrk_david',
    workerName: 'David Kowalski',
    leaveType: 'compassionate' as const,
    startDate: '2026-12-29',
    endDate: '2026-12-30',
    daysCount: 2,
    paidLeave: true,
    reason: 'Family medical appointment out of town.',
    status: 'pending' as const,
    approvedBy: '',
    notes: 'Finish sprayer pump rebuild before leaving.',
  },
];

export const SAMPLE_PAYROLL_RUNS = [
  {
    id: 'pay_2611_samuel',
    runCode: 'PAY-2026-11',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    payDate: '2026-11-30',
    workerId: 'wrk_samuel',
    workerName: 'Samuel Osei',
    department: 'crops' as const,
    regularHours: 160,
    overtimeHours: 8,
    pieceUnits: 0,
    basePay: 3200,
    hourlyPay: 0,
    overtimePay: 288,
    piecePay: 0,
    paidLeavePay: 0,
    bonus: 150,
    grossPay: 3638,
    taxDeduction: 436.56,
    socialSecurityDeduction: 218.28,
    advanceDeduction: 0,
    otherDeduction: 0,
    netPay: 2983.16,
    paymentMethod: 'bank_transfer' as const,
    paymentRef: 'ACH-2611-001',
    status: 'paid' as const,
    postedToLedger: true,
    notes: 'Includes wheat seeding completion bonus.',
  },
  {
    id: 'pay_2611_elena',
    runCode: 'PAY-2026-11',
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    payDate: '2026-11-30',
    workerId: 'wrk_elena',
    workerName: 'Elena Ruiz',
    department: 'livestock' as const,
    regularHours: 160,
    overtimeHours: 10,
    pieceUnits: 0,
    basePay: 3650,
    hourlyPay: 0,
    overtimePay: 390,
    piecePay: 0,
    paidLeavePay: 0,
    bonus: 200,
    grossPay: 4240,
    taxDeduction: 551.2,
    socialSecurityDeduction: 254.4,
    advanceDeduction: 150,
    otherDeduction: 0,
    netPay: 3284.4,
    paymentMethod: 'bank_transfer' as const,
    paymentRef: 'ACH-2611-002',
    status: 'paid' as const,
    postedToLedger: true,
    notes: 'Includes milk quality SCC bonus; $150 mid-month advance recovered.',
  },
  {
    id: 'pay_2612_david',
    runCode: 'PAY-2026-12',
    periodStart: '2026-12-01',
    periodEnd: '2026-12-15',
    payDate: '2026-12-23',
    workerId: 'wrk_david',
    workerName: 'David Kowalski',
    department: 'machinery' as const,
    regularHours: 80,
    overtimeHours: 6,
    pieceUnits: 0,
    basePay: 0,
    hourlyPay: 2240,
    overtimePay: 252,
    piecePay: 0,
    paidLeavePay: 0,
    bonus: 0,
    grossPay: 2492,
    taxDeduction: 299.04,
    socialSecurityDeduction: 149.52,
    advanceDeduction: 0,
    otherDeduction: 25,
    netPay: 2018.44,
    paymentMethod: 'bank_transfer' as const,
    paymentRef: 'ACH-2612-003',
    status: 'approved' as const,
    postedToLedger: false,
    notes: 'Ready for bank batch release. Boot allowance deduction $25.',
  },
  {
    id: 'pay_2612_maya',
    runCode: 'PAY-2026-12',
    periodStart: '2026-12-01',
    periodEnd: '2026-12-15',
    payDate: '2026-12-23',
    workerId: 'wrk_maya',
    workerName: 'Maya Patel',
    department: 'crops' as const,
    regularHours: 42,
    overtimeHours: 0,
    pieceUnits: 1480,
    basePay: 0,
    hourlyPay: 756,
    overtimePay: 0,
    piecePay: 666,
    paidLeavePay: 288,
    bonus: 75,
    grossPay: 1785,
    taxDeduction: 142.8,
    socialSecurityDeduction: 107.1,
    advanceDeduction: 0,
    otherDeduction: 0,
    netPay: 1535.1,
    paymentMethod: 'mobile_money' as const,
    paymentRef: '',
    status: 'draft' as const,
    postedToLedger: false,
    notes: 'Includes 2 paid sick days + 1,480 kg tomato piece-rate harvest.',
  },
];

export const SAMPLE_EXTRA_LABOR_LOGS = [
  {
    id: 'lbr_elena_1',
    workerName: 'Elena Ruiz',
    role: 'Dairy & Herd Supervisor',
    date: '2026-12-22',
    hoursWorked: 9.5,
    hourlyRate: 26,
    pieceCount: 0,
    pieceRate: 0,
    unitLabel: 'hrs',
    totalPay: 247,
    taskTitle: 'Morning/Evening milking parlor & ration check',
  },
  {
    id: 'lbr_david_1',
    workerName: 'David Kowalski',
    role: 'Fleet & Maintenance Tech',
    date: '2026-12-22',
    hoursWorked: 8,
    hourlyRate: 28,
    pieceCount: 0,
    pieceRate: 0,
    unitLabel: 'hrs',
    totalPay: 224,
    taskTitle: 'Hardi 3300 sprayer pump teardown & gasket kit',
  },
  {
    id: 'lbr_tom_1',
    workerName: 'Thomas Mutua',
    role: 'Relief Milker & Pasture Hand',
    date: '2026-12-20',
    hoursWorked: 7,
    hourlyRate: 21,
    pieceCount: 0,
    pieceRate: 0,
    unitLabel: 'hrs',
    totalPay: 147,
    taskTitle: 'Weekend milking relief & Pasture E fence tensioning',
  },
];

export async function seedSampleLabor(
  uid: string,
  existingIds: {
    workers: Set<string>;
    leaveRequests: Set<string>;
    payrollRuns: Set<string>;
    laborLogs: Set<string>;
  }
): Promise<number> {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  let added = 0;

  try {
    for (const w of SAMPLE_WORKERS) {
      if (existingIds.workers.has(w.id)) continue;
      batch.set(doc(db, 'workers', w.id), {
        ownerId: uid,
        employeeCode: w.employeeCode,
        fullName: w.fullName,
        role: w.role,
        department: w.department,
        employmentType: w.employmentType,
        status: w.status,
        hireDate: w.hireDate,
        payFrequency: w.payFrequency,
        hourlyRate: w.hourlyRate,
        baseSalary: w.baseSalary,
        pieceRateDefault: w.pieceRateDefault,
        overtimeMultiplier: w.overtimeMultiplier,
        annualLeaveEntitlement: w.annualLeaveEntitlement,
        sickLeaveEntitlement: w.sickLeaveEntitlement,
        paymentMethod: w.paymentMethod,
        paymentAccountRef: w.paymentAccountRef,
        phone: w.phone,
        emergencyContact: w.emergencyContact,
        certifications: w.certifications,
        notes: w.notes,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    for (const l of SAMPLE_LEAVE_REQUESTS) {
      if (existingIds.leaveRequests.has(l.id)) continue;
      batch.set(doc(db, 'leaveRequests', l.id), {
        ownerId: uid,
        workerId: l.workerId,
        workerName: l.workerName,
        leaveType: l.leaveType,
        startDate: l.startDate,
        endDate: l.endDate,
        daysCount: l.daysCount,
        paidLeave: l.paidLeave,
        reason: l.reason,
        status: l.status,
        approvedBy: l.approvedBy,
        notes: l.notes,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    for (const p of SAMPLE_PAYROLL_RUNS) {
      if (existingIds.payrollRuns.has(p.id)) continue;
      batch.set(doc(db, 'payrollRuns', p.id), {
        ownerId: uid,
        runCode: p.runCode,
        periodStart: p.periodStart,
        periodEnd: p.periodEnd,
        payDate: p.payDate,
        workerId: p.workerId,
        workerName: p.workerName,
        department: p.department,
        regularHours: p.regularHours,
        overtimeHours: p.overtimeHours,
        pieceUnits: p.pieceUnits,
        basePay: p.basePay,
        hourlyPay: p.hourlyPay,
        overtimePay: p.overtimePay,
        piecePay: p.piecePay,
        paidLeavePay: p.paidLeavePay,
        bonus: p.bonus,
        grossPay: p.grossPay,
        taxDeduction: p.taxDeduction,
        socialSecurityDeduction: p.socialSecurityDeduction,
        advanceDeduction: p.advanceDeduction,
        otherDeduction: p.otherDeduction,
        netPay: p.netPay,
        paymentMethod: p.paymentMethod,
        paymentRef: p.paymentRef,
        status: p.status,
        postedToLedger: p.postedToLedger,
        notes: p.notes,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    for (const lg of SAMPLE_EXTRA_LABOR_LOGS) {
      if (existingIds.laborLogs.has(lg.id)) continue;
      batch.set(doc(db, 'laborLogs', lg.id), {
        ownerId: uid,
        workerName: lg.workerName,
        role: lg.role,
        date: lg.date,
        hoursWorked: lg.hoursWorked,
        hourlyRate: lg.hourlyRate,
        pieceCount: lg.pieceCount,
        pieceRate: lg.pieceRate,
        unitLabel: lg.unitLabel,
        totalPay: lg.totalPay,
        taskTitle: lg.taskTitle,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    if (added > 0) {
      await batch.commit();
    }
    return added;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sample_labor_batch');
  }
}

export const SAMPLE_ROLES = [
  {
    id: 'role_owner',
    name: 'Owner / Admin',
    code: 'owner',
    description: 'Unrestricted workspace administrator with full CRUD, approvals, RBAC management, and audit access.',
    isSystem: true,
    allowedPages: ['overview', 'crops', 'livestock', 'inventory', 'financials', 'labor', 'compliance', 'agtech', 'settings'],
    createPages: ['overview', 'crops', 'livestock', 'inventory', 'financials', 'labor', 'compliance', 'agtech', 'settings'],
    editPages: ['overview', 'crops', 'livestock', 'inventory', 'financials', 'labor', 'compliance', 'agtech', 'settings'],
    deletePages: ['overview', 'crops', 'livestock', 'inventory', 'financials', 'labor', 'compliance', 'agtech', 'settings'],
    canApprove: true,
    canExport: true,
    canManageUsers: true,
    canViewAudit: true,
  },
  {
    id: 'role_farm_manager',
    name: 'Farm Manager',
    code: 'farm_manager',
    description: 'Full operational control across crops, livestock, inventory, labor, compliance, and IoT without user-role admin.',
    isSystem: true,
    allowedPages: ['overview', 'crops', 'livestock', 'inventory', 'financials', 'labor', 'compliance', 'agtech'],
    createPages: ['crops', 'livestock', 'inventory', 'labor', 'compliance', 'agtech'],
    editPages: ['crops', 'livestock', 'inventory', 'labor', 'compliance', 'agtech'],
    deletePages: ['crops', 'livestock', 'labor'],
    canApprove: true,
    canExport: true,
    canManageUsers: false,
    canViewAudit: true,
  },
  {
    id: 'role_agronomist',
    name: 'Agronomist',
    code: 'agronomist',
    description: 'Manages field plots, scouting, harvest logs, sensor alerts, and read-only input stock.',
    isSystem: false,
    allowedPages: ['overview', 'crops', 'inventory', 'compliance', 'agtech'],
    createPages: ['crops', 'compliance'],
    editPages: ['crops', 'agtech'],
    deletePages: [],
    canApprove: false,
    canExport: true,
    canManageUsers: false,
    canViewAudit: false,
  },
  {
    id: 'role_livestock_lead',
    name: 'Livestock & Dairy Lead',
    code: 'livestock_lead',
    description: 'Full daily dairy operations, animal registry, vet care, breeding, and feed stock visibility.',
    isSystem: false,
    allowedPages: ['overview', 'livestock', 'inventory', 'labor'],
    createPages: ['livestock'],
    editPages: ['livestock'],
    deletePages: [],
    canApprove: false,
    canExport: true,
    canManageUsers: false,
    canViewAudit: false,
  },
  {
    id: 'role_accountant',
    name: 'Accountant & Payroll',
    code: 'accountant',
    description: 'Manages commercial GL transactions, budgets, payroll disbursements, and reads inventory & farm overview.',
    isSystem: false,
    allowedPages: ['overview', 'financials', 'labor', 'inventory'],
    createPages: ['financials', 'labor'],
    editPages: ['financials', 'labor'],
    deletePages: [],
    canApprove: true,
    canExport: true,
    canManageUsers: false,
    canViewAudit: true,
  },
  {
    id: 'role_field_worker',
    name: 'Field Worker',
    code: 'field_worker',
    description: 'Task execution and daily logging only — no delete rights, no financials, and no settings access.',
    isSystem: false,
    allowedPages: ['overview', 'crops', 'livestock', 'labor'],
    createPages: ['crops', 'livestock', 'labor'],
    editPages: [],
    deletePages: [],
    canApprove: false,
    canExport: false,
    canManageUsers: false,
    canViewAudit: false,
  },
  {
    id: 'role_auditor',
    name: 'External Auditor',
    code: 'auditor',
    description: 'Read-only access to traceability, compliance, financials, inventory movements, and system audit logs.',
    isSystem: false,
    allowedPages: ['overview', 'financials', 'inventory', 'compliance', 'settings'],
    createPages: [],
    editPages: [],
    deletePages: [],
    canApprove: false,
    canExport: true,
    canManageUsers: false,
    canViewAudit: true,
  },
];

export async function seedSampleRbac(
  uid: string,
  ownerEmail: string,
  ownerName: string,
  existingIds: {
    workspaceRoles: Set<string>;
    workspaceMembers: Set<string>;
  }
): Promise<number> {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  const today = new Date().toISOString().slice(0, 10);
  const timeStr = new Date().toTimeString().slice(0, 8);
  let added = 0;

  try {
    for (const r of SAMPLE_ROLES) {
      if (existingIds.workspaceRoles.has(r.id)) continue;
      batch.set(doc(db, 'workspaceRoles', r.id), {
        ownerId: uid,
        name: r.name,
        code: r.code,
        description: r.description,
        isSystem: r.isSystem,
        allowedPages: r.allowedPages,
        createPages: r.createPages,
        editPages: r.editPages,
        deletePages: r.deletePages,
        canApprove: r.canApprove,
        canExport: r.canExport,
        canManageUsers: r.canManageUsers,
        canViewAudit: r.canViewAudit,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    const sampleMembers = [
      {
        id: 'mem_owner',
        memberUid: uid,
        displayName: (ownerName || 'Workspace Owner').slice(0, 100),
        email: (ownerEmail || 'owner@aldercreekfarm.com').slice(0, 160),
        roleId: 'role_owner',
        roleName: 'Owner / Admin',
        department: 'admin',
        status: 'active',
        notes: 'Primary workspace owner and security administrator.',
        lastActiveAt: `${today} ${timeStr.slice(0, 5)}`,
      },
      {
        id: 'mem_elena',
        memberUid: '',
        displayName: 'Elena Ruiz',
        email: 'elena.ruiz@aldercreekfarm.com',
        roleId: 'role_livestock_lead',
        roleName: 'Livestock & Dairy Lead',
        department: 'livestock',
        status: 'active',
        notes: 'Manages parlor milking, rations, and herd health logs.',
        lastActiveAt: '2026-12-22 18:40',
      },
      {
        id: 'mem_marcus',
        memberUid: '',
        displayName: 'Marcus Vance',
        email: 'marcus.vance@aldercreekfarm.com',
        roleId: 'role_agronomist',
        roleName: 'Agronomist',
        department: 'crops',
        status: 'active',
        notes: 'Field scouting, NDVI checks, and GlobalG.A.P. input records.',
        lastActiveAt: '2026-12-22 16:15',
      },
      {
        id: 'mem_grace',
        memberUid: '',
        displayName: 'Grace Njeri',
        email: 'grace.njeri@aldercreekfarm.com',
        roleId: 'role_accountant',
        roleName: 'Accountant & Payroll',
        department: 'admin',
        status: 'active',
        notes: 'Commercial GL, AR/AP aging, budgets, and biweekly payroll.',
        lastActiveAt: '2026-12-22 17:02',
      },
      {
        id: 'mem_david',
        memberUid: '',
        displayName: 'David Kowalski',
        email: 'david.k@aldercreekfarm.com',
        roleId: 'role_field_worker',
        roleName: 'Field Worker',
        department: 'machinery',
        status: 'invited',
        notes: 'Pending first Google sign-in verification.',
        lastActiveAt: '',
      },
    ];

    for (const m of sampleMembers) {
      if (existingIds.workspaceMembers.has(m.id)) continue;
      batch.set(doc(db, 'workspaceMembers', m.id), {
        ownerId: uid,
        memberUid: m.memberUid,
        displayName: m.displayName,
        email: m.email,
        roleId: m.roleId,
        roleName: m.roleName,
        department: m.department,
        status: m.status,
        notes: m.notes,
        lastActiveAt: m.lastActiveAt,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    if (added > 0) {
      batch.set(doc(db, 'auditLogs', `aud_seed_rbac_${Date.now().toString(36)}`), {
        ownerId: uid,
        actorUid: uid,
        actorName: (ownerName || 'Workspace Owner').slice(0, 100),
        actorEmail: (ownerEmail || '').slice(0, 160),
        actorRole: 'Owner / Admin',
        action: 'seed_data',
        module: 'settings',
        entityType: 'RBAC Configuration',
        entityId: 'sample_rbac',
        summary: `Initialized ${added} default access roles and team member assignments.`,
        severity: 'info',
        date: today,
        time: timeStr,
        createdAt: now,
        updatedAt: now,
      });
      await batch.commit();
    }

    return added;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sample_rbac_batch');
  }
}

export async function seedSampleCrops(
  uid: string,
  existingIds: {
    fields: Set<string>;
    scoutingLogs: Set<string>;
    harvestRecords: Set<string>;
    cropActivities: Set<string>;
    soilTests: Set<string>;
  }
): Promise<number> {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  let added = 0;

  try {
    const sampleFields = [
      {
        id: 'fld_north_wheat',
        name: 'North Ridge Block A',
        code: 'BLK-A',
        acreage: 84,
        soilType: 'Silt Loam',
        crop: 'Winter Wheat',
        variety: 'Stephens Soft White',
        stage: 'maturing',
        plantingDate: '2026-09-18',
        expectedHarvest: '2027-01-12',
        ndvi: 0.78,
        moisturePct: 58,
        polygonPoints: '40,36 300,28 318,170 52,182',
        irrigationType: 'Center Pivot',
        notes: 'Protein levels tracking above target; moisture probe holding steady.',
      },
      {
        id: 'fld_east_corn',
        name: 'East Terrace Block B',
        code: 'BLK-B',
        acreage: 72,
        soilType: 'Clay Loam',
        crop: 'Sweet Corn',
        variety: 'Pioneer P1197',
        stage: 'flowering',
        plantingDate: '2026-09-02',
        expectedHarvest: '2027-01-24',
        ndvi: 0.84,
        moisturePct: 41,
        polygonPoints: '316,28 560,40 546,184 334,172',
        irrigationType: 'Drip Lines',
        notes: 'Schedule irrigation pass before Friday heat spike.',
      },
      {
        id: 'fld_orchard_veg',
        name: 'Creek Bend Block C',
        code: 'BLK-C',
        acreage: 38,
        soilType: 'Alluvial Loam',
        crop: 'Organic Tomatoes',
        variety: 'Roma VF',
        stage: 'flowering',
        plantingDate: '2026-10-10',
        expectedHarvest: '2027-01-08',
        ndvi: 0.56,
        moisturePct: 33,
        polygonPoints: '576,42 758,56 742,216 562,190',
        irrigationType: 'Subsurface Drip',
        notes: 'Minor leaf spot noted along western edge; bio-fungicide applied.',
      },
      {
        id: 'fld_south_soy',
        name: 'South Flat Block D',
        code: 'BLK-D',
        acreage: 64,
        soilType: 'Sandy Loam',
        crop: 'Soybeans',
        variety: 'Asgrow AG26',
        stage: 'vegetative',
        plantingDate: '2026-11-04',
        expectedHarvest: '2027-03-10',
        ndvi: 0.72,
        moisturePct: 62,
        polygonPoints: '54,198 320,186 336,392 48,376',
        irrigationType: 'Lateral Move',
        notes: 'Uniform emergence following cover crop incorporation.',
      },
      {
        id: 'fld_pasture_e',
        name: 'Meadow Pasture Block E',
        code: 'PAS-E',
        acreage: 54,
        soilType: 'Peat Loam',
        crop: 'Ryegrass & Clover',
        variety: 'Perennial Mix',
        stage: 'vegetative',
        plantingDate: '2026-03-15',
        expectedHarvest: '2027-04-30',
        ndvi: 0.87,
        moisturePct: 68,
        polygonPoints: '338,188 548,200 562,388 352,394',
        irrigationType: 'Rainfed',
        notes: 'Rotational grazing paddock for milking herd.',
      },
    ];

    for (const f of sampleFields) {
      if (existingIds.fields.has(f.id)) continue;
      batch.set(doc(db, 'fields', f.id), {
        ownerId: uid,
        name: f.name,
        code: f.code,
        acreage: f.acreage,
        soilType: f.soilType,
        crop: f.crop,
        variety: f.variety,
        stage: f.stage,
        plantingDate: f.plantingDate,
        expectedHarvest: f.expectedHarvest,
        ndvi: f.ndvi,
        moisturePct: f.moisturePct,
        polygonPoints: f.polygonPoints,
        irrigationType: f.irrigationType,
        notes: f.notes,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    const sampleScouting = [
      {
        id: 'sct_leafspot',
        fieldId: 'fld_orchard_veg',
        fieldName: 'Creek Bend Block C',
        date: '2026-12-18',
        issue: 'Early Blight Leaf Spot',
        severity: 'moderate',
        treatment: 'Copper hydroxide organic spray (1.2 L/ac)',
        efficacyPct: 78,
        status: 'treated',
      },
      {
        id: 'sct_aphids',
        fieldId: 'fld_east_corn',
        fieldName: 'East Terrace Block B',
        date: '2026-12-20',
        issue: 'Corn Leaf Aphid Cluster',
        severity: 'low',
        treatment: 'Monitoring beneficial ladybeetle activity',
        efficacyPct: 90,
        status: 'monitoring',
      },
    ];

    for (const s of sampleScouting) {
      if (existingIds.scoutingLogs.has(s.id)) continue;
      batch.set(doc(db, 'scoutingLogs', s.id), {
        ownerId: uid,
        fieldId: s.fieldId,
        fieldName: s.fieldName,
        date: s.date,
        issue: s.issue,
        severity: s.severity,
        treatment: s.treatment,
        efficacyPct: s.efficacyPct,
        status: s.status,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    const sampleHarvests = [
      {
        id: 'hrv_tom_batch1',
        fieldId: 'fld_orchard_veg',
        fieldName: 'Creek Bend Block C',
        crop: 'Organic Tomatoes',
        date: '2026-12-12',
        weightKg: 6420,
        grade: 'Organic',
        storageLocation: 'Cold Storage Bay 1',
        lotCode: 'LOT-2612-TOM1',
      },
      {
        id: 'hrv_wheat_early',
        fieldId: 'fld_north_wheat',
        fieldName: 'North Ridge Block A',
        crop: 'Winter Wheat',
        date: '2026-12-19',
        weightKg: 18400,
        grade: 'Grade A',
        storageLocation: 'Silo 1 — Grain',
        lotCode: 'LOT-2612-WHT1',
      },
    ];

    for (const h of sampleHarvests) {
      if (existingIds.harvestRecords.has(h.id)) continue;
      batch.set(doc(db, 'harvestRecords', h.id), {
        ownerId: uid,
        fieldId: h.fieldId,
        fieldName: h.fieldName,
        crop: h.crop,
        date: h.date,
        weightKg: h.weightKg,
        grade: h.grade,
        storageLocation: h.storageLocation,
        lotCode: h.lotCode,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    const sampleActivities = [
      {
        id: 'act_wheat_seed',
        fieldId: 'fld_north_wheat',
        fieldName: 'North Ridge Block A',
        date: '2026-09-18',
        activityType: 'planting',
        productName: 'Stephens Soft White Wheat Seed',
        applicationRate: '55 kg/ac',
        areaCovered: 84,
        quantityUsed: 4620,
        unit: 'kg',
        unitCost: 0.62,
        totalCost: 2864.4,
        operator: 'Marcus Vance',
        machineryUsed: 'John Deere 6155M + Drill',
        phiDays: 0,
        reiHours: 0,
        status: 'completed',
        notes: 'Direct drilled into residue at 3.5 cm depth.',
      },
      {
        id: 'act_wheat_fert',
        fieldId: 'fld_north_wheat',
        fieldName: 'North Ridge Block A',
        date: '2026-11-02',
        activityType: 'fertilization',
        productName: 'Urea 46-0-0 Top-Dress',
        applicationRate: '65 kg/ac',
        areaCovered: 84,
        quantityUsed: 5460,
        unit: 'kg',
        unitCost: 0.54,
        totalCost: 2948.4,
        operator: 'David Kowalski',
        machineryUsed: 'Case IH Broadcast Spreader',
        phiDays: 0,
        reiHours: 4,
        status: 'completed',
        notes: 'Split nitrogen application ahead of winter tillering.',
      },
      {
        id: 'act_corn_drip',
        fieldId: 'fld_east_corn',
        fieldName: 'East Terrace Block B',
        date: '2026-12-16',
        activityType: 'irrigation',
        productName: 'Sub-canopy Drip Cycle',
        applicationRate: '22 mm/pass',
        areaCovered: 72,
        quantityUsed: 22,
        unit: 'mm',
        unitCost: 8.5,
        totalCost: 187,
        operator: 'Elena Brooks',
        machineryUsed: 'Pump Station #2',
        phiDays: 0,
        reiHours: 0,
        status: 'completed',
        notes: 'Tasseling water demand peak; soil sensor rose from 34% to 45%.',
      },
      {
        id: 'act_tom_spray',
        fieldId: 'fld_orchard_veg',
        fieldName: 'Creek Bend Block C',
        date: '2026-12-20',
        activityType: 'spraying',
        productName: 'Copper Hydroxide Bio-Fungicide',
        applicationRate: '1.2 L/ac',
        areaCovered: 38,
        quantityUsed: 45.6,
        unit: 'L',
        unitCost: 19.5,
        totalCost: 889.2,
        operator: 'Marcus Vance',
        machineryUsed: 'Hardi Boom Sprayer',
        phiDays: 7,
        reiHours: 12,
        status: 'completed',
        notes: 'Applied on calm morning (<8 km/h wind) to control early blight.',
      },
      {
        id: 'act_soy_till',
        fieldId: 'fld_south_soy',
        fieldName: 'South Flat Block D',
        date: '2026-10-28',
        activityType: 'tillage',
        productName: 'Cover Crop Incorporation',
        applicationRate: '1 pass',
        areaCovered: 64,
        quantityUsed: 64,
        unit: 'ac',
        unitCost: 14,
        totalCost: 896,
        operator: 'David Kowalski',
        machineryUsed: 'John Deere 6155M + Disc',
        phiDays: 0,
        reiHours: 0,
        status: 'completed',
        notes: 'Shallow disking to preserve moisture before soybean drill.',
      },
      {
        id: 'act_soy_weed',
        fieldId: 'fld_south_soy',
        fieldName: 'South Flat Block D',
        date: '2026-12-10',
        activityType: 'weeding',
        productName: 'Inter-Row Mechanical Cultivation',
        applicationRate: '1 pass',
        areaCovered: 64,
        quantityUsed: 64,
        unit: 'ac',
        unitCost: 9.5,
        totalCost: 608,
        operator: 'Elena Brooks',
        machineryUsed: 'Row-Crop Cultivator',
        phiDays: 0,
        reiHours: 0,
        status: 'completed',
        notes: 'Clean between rows; zero herbicide required this cycle.',
      },
      {
        id: 'act_pasture_amend',
        fieldId: 'fld_pasture_e',
        fieldName: 'Meadow Pasture Block E',
        date: '2026-11-18',
        activityType: 'soil_amendment',
        productName: 'Dolomitic Lime Application',
        applicationRate: '1.2 tons/ac',
        areaCovered: 54,
        quantityUsed: 64.8,
        unit: 'tons',
        unitCost: 42,
        totalCost: 2721.6,
        operator: 'David Kowalski',
        machineryUsed: 'Lime Spreader Trailer',
        phiDays: 0,
        reiHours: 0,
        status: 'completed',
        notes: 'Raises peat loam pH toward 6.4 target for clover persistence.',
      },
      {
        id: 'act_corn_plan_fert',
        fieldId: 'fld_east_corn',
        fieldName: 'East Terrace Block B',
        date: '2026-12-26',
        activityType: 'fertilization',
        productName: 'Calcium Nitrate Fertigation',
        applicationRate: '18 kg/ac',
        areaCovered: 72,
        quantityUsed: 1296,
        unit: 'kg',
        unitCost: 0.78,
        totalCost: 1010.88,
        operator: 'Marcus Vance',
        machineryUsed: 'Drip Venturi Injector',
        phiDays: 0,
        reiHours: 0,
        status: 'planned',
        notes: 'Scheduled ear-fill boost pending soil moisture recovery.',
      },
    ];

    for (const a of sampleActivities) {
      if (existingIds.cropActivities.has(a.id)) continue;
      batch.set(doc(db, 'cropActivities', a.id), {
        ownerId: uid,
        fieldId: a.fieldId,
        fieldName: a.fieldName,
        date: a.date,
        activityType: a.activityType,
        productName: a.productName,
        applicationRate: a.applicationRate,
        areaCovered: a.areaCovered,
        quantityUsed: a.quantityUsed,
        unit: a.unit,
        unitCost: a.unitCost,
        totalCost: a.totalCost,
        operator: a.operator,
        machineryUsed: a.machineryUsed,
        phiDays: a.phiDays,
        reiHours: a.reiHours,
        status: a.status,
        notes: a.notes,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    const sampleSoilTests = [
      {
        id: 'soil_blk_a',
        fieldId: 'fld_north_wheat',
        fieldName: 'North Ridge Block A',
        sampleDate: '2026-09-05',
        labName: 'Willamette AgriLab',
        depthCm: 20,
        ph: 6.5,
        organicMatterPct: 3.8,
        nitrogenPpm: 42,
        phosphorusPpm: 36,
        potassiumPpm: 195,
        cec: 18.4,
        moisturePct: 54,
        ecDsM: 0.6,
        status: 'optimal',
        recommendation: 'Balanced fertility. Continue split N top-dress program.',
        notes: 'Composite of 12 cores across W-pattern transect.',
      },
      {
        id: 'soil_blk_b',
        fieldId: 'fld_east_corn',
        fieldName: 'East Terrace Block B',
        sampleDate: '2026-08-22',
        labName: 'Willamette AgriLab',
        depthCm: 25,
        ph: 6.2,
        organicMatterPct: 3.1,
        nitrogenPpm: 24,
        phosphorusPpm: 31,
        potassiumPpm: 162,
        cec: 22.1,
        moisturePct: 43,
        ecDsM: 0.9,
        status: 'attention',
        recommendation: 'Nitrogen trending low for flowering sweet corn; apply 18 kg/ac Ca(NO3)2.',
        notes: 'Clay loam holding nutrients well; check subsurface compaction.',
      },
      {
        id: 'soil_blk_c',
        fieldId: 'fld_orchard_veg',
        fieldName: 'Creek Bend Block C',
        sampleDate: '2026-10-01',
        labName: 'Pacific Soil Diagnostics',
        depthCm: 15,
        ph: 5.7,
        organicMatterPct: 4.5,
        nitrogenPpm: 38,
        phosphorusPpm: 48,
        potassiumPpm: 140,
        cec: 16.9,
        moisturePct: 35,
        ecDsM: 1.2,
        status: 'attention',
        recommendation: 'Apply agricultural lime (0.8 tons/ac) and supplemental sulfate of potash.',
        notes: 'Organic block — prioritize OMRI-listed amendments.',
      },
      {
        id: 'soil_blk_d',
        fieldId: 'fld_south_soy',
        fieldName: 'South Flat Block D',
        sampleDate: '2026-10-20',
        labName: 'Willamette AgriLab',
        depthCm: 20,
        ph: 6.6,
        organicMatterPct: 2.6,
        nitrogenPpm: 19,
        phosphorusPpm: 28,
        potassiumPpm: 175,
        cec: 12.8,
        moisturePct: 58,
        ecDsM: 0.4,
        status: 'optimal',
        recommendation: 'Ideal pH for legume nodulation. Maintain cover crop residue for OM boost.',
        notes: 'Sandy loam drains rapidly; monitor irrigation frequency.',
      },
      {
        id: 'soil_pas_e',
        fieldId: 'fld_pasture_e',
        fieldName: 'Meadow Pasture Block E',
        sampleDate: '2026-11-01',
        labName: 'Pacific Soil Diagnostics',
        depthCm: 15,
        ph: 5.4,
        organicMatterPct: 6.2,
        nitrogenPpm: 51,
        phosphorusPpm: 22,
        potassiumPpm: 150,
        cec: 26.5,
        moisturePct: 67,
        ecDsM: 0.5,
        status: 'deficient',
        recommendation: 'Acidic peat soil restricting clover vigor. Apply dolomitic lime + rock phosphate.',
        notes: 'Lime pass completed 2026-11-18; re-test in spring 2027.',
      },
    ];

    for (const t of sampleSoilTests) {
      if (existingIds.soilTests.has(t.id)) continue;
      batch.set(doc(db, 'soilTests', t.id), {
        ownerId: uid,
        fieldId: t.fieldId,
        fieldName: t.fieldName,
        sampleDate: t.sampleDate,
        labName: t.labName,
        depthCm: t.depthCm,
        ph: t.ph,
        organicMatterPct: t.organicMatterPct,
        nitrogenPpm: t.nitrogenPpm,
        phosphorusPpm: t.phosphorusPpm,
        potassiumPpm: t.potassiumPpm,
        cec: t.cec,
        moisturePct: t.moisturePct,
        ecDsM: t.ecDsM,
        status: t.status,
        recommendation: t.recommendation,
        notes: t.notes,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }

    if (added > 0) {
      await batch.commit();
    }
    return added;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sample_crops_batch');
  }
}
