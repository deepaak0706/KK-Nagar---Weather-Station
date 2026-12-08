const express = require("express");
const fetch = require("node-fetch");
const { Pool } = require('pg');
const path = require("path");
const app = express();
// Never let browsers, PWAs or CDNs reuse stale live data.
app.use((req, res, next) => {
    if (req.path.startsWith('/api/') || req.path === '/weather') {
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
        res.set('Pragma', 'no-cache');
        res.set('Expires', '0');
    }
    next();
});

app.use(express.static('public'));

const pool = new Pool({
    connectionString: process.env.POSTGRES_URL,
    ssl: {
        rejectUnauthorized: false
    }
});

// Existing — DO NOT TOUCH THIS
const APPLICATION_KEY = process.env.APPLICATION_KEY;
const API_KEY = process.env.API_KEY;
const MAC = process.env.MAC;


// New — Neelangarai
const NL_APPLICATION_KEY = process.env.NL_APPLICATION_KEY;
const NL_API_KEY = process.env.NL_API_KEY;
const NL_MAC = process.env.NL_MAC;

// New — Ayyapakkam
const AYYA_APPLICATION_KEY = process.env.AYYA_APPLICATION_KEY;
const AYYA_API_KEY = process.env.AYYA_API_KEY;
const AYYA_MAC = process.env.AYYA_MAC;

// New — Sanatorium (Ecowitt)
const SANATORIUM_APPLICATION_KEY = process.env.SANATORIUM_APPLICATION_KEY;
const SANATORIUM_API_KEY = process.env.SANATORIUM_API_KEY;
const SANATORIUM_MAC = process.env.SANATORIUM_MAC;

// New — Anna Nagar
const AN_APPLICATION_KEY = process.env.AN_APPLICATION_KEY;
const AN_API_KEY = process.env.AN_API_KEY;
const AN_MAC = process.env.AN_MAC;

// New — Chromepet (Ecowitt)
const CP_APPLICATION_KEY = process.env.CP_APPLICATION_KEY;
const CP_API_KEY = process.env.CP_API_KEY;
const CP_MAC = process.env.CP_MAC;

// =============================================
// STATION CONFIGURATION
// =============================================

const STATIONS = {
    kknagar: {
        id: 'kknagar',
        name: 'KK Nagar',
        type: 'ecowitt',
        appKey: APPLICATION_KEY,
        apiKey: API_KEY,
        mac: MAC,
        nemPresetMm: 0.5,
        yearlyBaseline: 375.0,
        // ← ADD THESE 4 LINES:
        dataStartYear: 2019,
        dataEndYear: 2026,
        summaryStartYear: 2026,
        summaryEndYear: 2032,
    },
    neelangarai: {
        id: 'neelangarai',
        name: 'Neelangarai',
        type: 'ambient',
        appKey: NL_APPLICATION_KEY,
        apiKey: NL_API_KEY,
        mac: NL_MAC,
        yearlyBaseline: 0,
        // ← ADD THESE 4 LINES:
        dataStartYear: 2020,
        dataEndYear: 2026,
        summaryStartYear: 2026,
        summaryEndYear: 2032,
    },

    ayyapakkam: {
        id: 'ayyapakkam',
        name: 'Ayyapakkam',
        type: 'ambient',
        appKey: AYYA_APPLICATION_KEY,
        apiKey: AYYA_API_KEY,
        mac: AYYA_MAC,
        yearlyBaseline: 0,
        nemPresetMm: 0,
        dataStartYear: 2020,
        dataEndYear: 2026,
        summaryStartYear: 2026,
        summaryEndYear: 2032,
    },

        sanatorium: {
        id: 'sanatorium',
        name: 'Sanatorium',
        type: 'ecowitt',
        appKey: SANATORIUM_APPLICATION_KEY,
        apiKey: SANATORIUM_API_KEY,
        mac: SANATORIUM_MAC,
        yearlyBaseline: 0,
        dataStartYear: 2020,
        dataEndYear: 2026,
        summaryStartYear: 2026,
        summaryEndYear: 2032,
    },
        annanagar: {
        id: 'annanagar',
        name: 'Madras - Monsoon ANW',
        type: 'ecowitt',            // or 'ambient'
        appKey: AN_APPLICATION_KEY,
        apiKey: AN_API_KEY,
        mac: AN_MAC,
        yearlyBaseline: 0,
        nemPresetMm: 19.2,
        dataStartYear: 2026,        // year this station started logging
        dataEndYear: 2026,
        summaryStartYear: 2026,
        summaryEndYear: 2032,
    },
    
    // New — Chromepet (Ecowitt, no outdoor temp/humidity/dew point: indoor → channel average fallback)
    chromepet: {
        id: 'chromepet',
        name: 'Chromepet',
        type: 'ecowitt',
        appKey: CP_APPLICATION_KEY,
        apiKey: CP_API_KEY,
        mac: CP_MAC,
        yearlyBaseline: 0,
        nemPresetMm: 183.6,
        indoorFallback: true,
        dataStartYear: 2026,
        dataEndYear: 2026,
        summaryStartYear: 2026,
        summaryEndYear: 2032,
    },
};


// =============================================
// PER-STATION MEMORY STATE
// =============================================
const stationState = {
    kknagar: { 
        cachedData: null, lastFetchTime: 0, lastDbWrite: 0,
        lastRainRaw: null, lastCalculatedRate: 0, lastRainTime: 0, 
        bufW: 0, bufG: 0, bufMaxT: -999, bufMinT: 999, bufRR: 0,
        tW: null, tG: null, tMaxT: null, tMinT: null, tRR: null,
        lastArchivedDate: null, dataChangedSinceLastRead: false,
        summaryCache: null, lastSummaryFetchDate: null, lastDateSeen: null,
        yearlyMidnightSnapshot: null,  // ← ADD THIS
        nemBaseDate: null, nemBaseRainMm: 0,
    },
    neelangarai: { 
        cachedData: null, lastFetchTime: 0, lastDbWrite: 0,
        lastRainRaw: null, lastCalculatedRate: 0, lastRainTime: 0, 
        bufW: 0, bufG: 0, bufMaxT: -999, bufMinT: 999, bufRR: 0,
        tW: null, tG: null, tMaxT: null, tMinT: null, tRR: null,
        lastArchivedDate: null, dataChangedSinceLastRead: false,
        summaryCache: null, lastSummaryFetchDate: null, lastDateSeen: null,
        nemBaseDate: null, nemBaseRainMm: 0,

    },

    ayyapakkam: { 
        cachedData: null, lastFetchTime: 0, lastDbWrite: 0,
        lastRainRaw: null, lastCalculatedRate: 0, lastRainTime: 0, 
        bufW: 0, bufG: 0, bufMaxT: -999, bufMinT: 999, bufRR: 0,
        tW: null, tG: null, tMaxT: null, tMinT: null, tRR: null,
        lastArchivedDate: null, dataChangedSinceLastRead: false,
        summaryCache: null, lastSummaryFetchDate: null, lastDateSeen: null,
        yearlyMidnightSnapshot: null,
        nemBaseDate: null, nemBaseRainMm: 0,
    },

        sanatorium: { 
        cachedData: null, lastFetchTime: 0, lastDbWrite: 0,
        lastRainRaw: null, lastCalculatedRate: 0, lastRainTime: 0, 
        bufW: 0, bufG: 0, bufMaxT: -999, bufMinT: 999, bufRR: 0,
        tW: null, tG: null, tMaxT: null, tMinT: null, tRR: null,
        lastArchivedDate: null, dataChangedSinceLastRead: false,
        summaryCache: null, lastSummaryFetchDate: null, lastDateSeen: null,
        yearlyMidnightSnapshot: null,
        nemBaseDate: null, nemBaseRainMm: 0,
    },
        annanagar: {
        cachedData: null, lastFetchTime: 0, lastDbWrite: 0,
        lastRainRaw: null, lastCalculatedRate: 0, lastRainTime: 0,
        bufW: 0, bufG: 0, bufMaxT: -999, bufMinT: 999, bufRR: 0,
        tW: null, tG: null, tMaxT: null, tMinT: null, tRR: null,
        lastArchivedDate: null, dataChangedSinceLastRead: false,
        summaryCache: null, lastSummaryFetchDate: null, lastDateSeen: null,
        yearlyMidnightSnapshot: null,
        nemBaseDate: null, nemBaseRainMm: 0,
    },
    chromepet: {
        cachedData: null, lastFetchTime: 0, lastDbWrite: 0,
        lastRainRaw: null, lastCalculatedRate: 0, lastRainTime: 0,
        bufW: 0, bufG: 0, bufMaxT: -999, bufMinT: 999, bufRR: 0,
        tW: null, tG: null, tMaxT: null, tMinT: null, tRR: null,
        lastArchivedDate: null, dataChangedSinceLastRead: false,
        summaryCache: null, lastSummaryFetchDate: null, lastDateSeen: null,
        yearlyMidnightSnapshot: null,
        nemBaseDate: null, nemBaseRainMm: 0,
        lastEnv: null,
    },
};


function resetStateBuffers(station) {
    const s = stationState[station.id];
    s.bufW = 0; s.bufG = 0; s.bufMaxT = -999; s.bufMinT = 999; s.bufRR = 0;
    s.tW = null; s.tG = null; s.tMaxT = null; s.tMinT = null; s.tRR = null;
}

function toMillimetresPerHour(rateInches) {
    const rate = Number(rateInches);
    return Number.isFinite(rate) ? parseFloat((rate * 25.4).toFixed(1)) : 0;
}

function keepHigherRainPeak(currentPeakMm, currentPeakTime, candidatePeakMm, candidatePeakTime) {
    const current = Number(currentPeakMm) || 0;
    const candidate = Number(candidatePeakMm) || 0;
    return candidate > current
        ? { value: candidate, time: candidatePeakTime || currentPeakTime }
        : { value: current, time: currentPeakTime };
}

function istDateParts(istDate) {
    const [year, month, day] = String(istDate).split('-').map(Number);
    return { year, month, day };
}

function monthNameFromIstDate(istDate) {
    const { year, month, day } = istDateParts(istDate);
    return new Date(Date.UTC(year, month - 1, day)).toLocaleString('en-US', {
        month: 'long', timeZone: 'UTC'
    });
}

function previousIstDate(istDate) {
    const { year, month, day } = istDateParts(istDate);
    return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}

// The historical_rainfall table is intentionally KK Nagar-only. The monthly
// value comes from finalized daily records, so it is safe across the provider's
// midnight reset and safe to run more than once.
async function maintainKKNagarHistoricalRainfall(client, todayISTStr) {
    const completedDate = previousIstDate(todayISTStr);
    const completedParts = istDateParts(completedDate);
    const completedMonth = monthNameFromIstDate(completedDate);
    const currentParts = istDateParts(todayISTStr);
    const currentMonth = monthNameFromIstDate(todayISTStr);

    // Prevent two overlapping serverless requests from creating duplicate rows
    // in a table that may not have a database unique constraint yet.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('kknagar-historical-rainfall'))");

    const totalResult = await client.query(`
        SELECT COALESCE(ROUND(SUM(total_rain_mm)::numeric, 1), 0) AS rainfall_mm
        FROM daily_max_records
        WHERE station_id = 'kknagar'
          AND record_date >= date_trunc('month', $1::date)::date
          AND record_date < (date_trunc('month', $1::date) + INTERVAL '1 month')::date
    `, [completedDate]);
    const rainfallMm = Number(totalResult.rows[0]?.rainfall_mm) || 0;

    const updated = await client.query(`
        UPDATE historical_rainfall
        SET rainfall_mm = $3
        WHERE year_val = $1 AND lower(month_val) = lower($2)
    `, [completedParts.year, completedMonth, rainfallMm]);
    if (updated.rowCount === 0) {
        await client.query(
            'INSERT INTO historical_rainfall (year_val, month_val, rainfall_mm) VALUES ($1, $2, $3)',
            [completedParts.year, completedMonth, rainfallMm]
        );
    }

    // A fresh month begins at 00:00 IST. Insert its initial 0.0 row now; the
    // next nightly rollup will replace it with the month-to-date total.
    const currentExists = await client.query(`
        SELECT 1 FROM historical_rainfall
        WHERE year_val = $1 AND lower(month_val) = lower($2)
        LIMIT 1
    `, [currentParts.year, currentMonth]);
    if (currentExists.rowCount === 0) {
        await client.query(
            'INSERT INTO historical_rainfall (year_val, month_val, rainfall_mm) VALUES ($1, $2, 0)',
            [currentParts.year, currentMonth]
        );
    }
}

async function getNEMRainfallMm(station, todayISTStr, currentDailyIn) {
    const { year, month } = istDateParts(todayISTStr);
    if (month < 10) return null;

    const state = stationState[station.id];
    if (state.nemBaseDate !== todayISTStr) {
        const seasonStart = `${year}-10-01`;
        const baseResult = await pool.query(`
            SELECT COALESCE(SUM(total_rain_mm), 0) AS rainfall_mm
            FROM daily_max_records
            WHERE station_id = $1
              AND record_date >= $2::date
              AND record_date < $3::date
        `, [station.id, seasonStart, todayISTStr]);
        state.nemBaseDate = todayISTStr;
        state.nemBaseRainMm = Number(baseResult.rows[0]?.rainfall_mm) || 0;
    }

    return Math.round((state.nemBaseRainMm + (Number(currentDailyIn) || 0) * 25.4 + (station.nemPresetMm || 0)) * 10) / 10;
}

async function loadBufferState(station) {
    const res = await pool.query(
        'SELECT * FROM buffer_state WHERE station_id = $1',
        [station.id]  // ← FIX: use station.id, not station.bufferId
    );
    const row = res.rows[0];
    if (!row) {
        // If row doesn't exist for this station, return defaults
        return {
            lastRainRaw: null,
            lastRainTime: 0,
            lastCalculatedRate: 0,
            bufW: 0, bufG: 0, bufMaxT: -999, bufMinT: 999, bufRR: 0,
            tW: null, tG: null, tMaxT: null, tMinT: null, tRR: null,
        };
    }
    return {
        lastRainRaw: row.last_rain_raw,
        lastRainTime: row.last_rain_time ? Number(row.last_rain_time) : 0,
        lastCalculatedRate: row.last_calculated_rate,
        bufW: row.buf_w,
        bufG: row.buf_g,
        bufMaxT: row.buf_max_t !== null ? row.buf_max_t : -999,    // ← FIX
        bufMinT: row.buf_min_t !== null ? row.buf_min_t : 999,      // ← FIX
        bufRR: row.buf_rr,
        tW: row.t_w,
        tG: row.t_g,
        tMaxT: row.t_max_t,
        tMinT: row.t_min_t,
        tRR: row.t_rr,
    };
}

async function saveBufferState(station, b) {
    await pool.query(`
        UPDATE buffer_state SET
            last_rain_raw = $1, last_rain_time = $2, last_calculated_rate = $3,
            buf_w = $4, buf_g = $5, buf_max_t = $6, buf_min_t = $7, buf_rr = $8,
            t_w = $9, t_g = $10, t_max_t = $11, t_min_t = $12, t_rr = $13
        WHERE station_id = $14
    `, [
        b.lastRainRaw, b.lastRainTime, b.lastCalculatedRate,
        b.bufW, b.bufG, b.bufMaxT, b.bufMinT, b.bufRR,
        b.tW, b.tG, b.tMaxT, b.tMinT, b.tRR,
        station.id  // ← FIX: use station.id
    ]);
}

async function resetBufferPeaksDB(station) {
    await pool.query(`
        UPDATE buffer_state SET
            buf_w = 0, buf_g = 0, buf_max_t = -999, buf_min_t = 999, buf_rr = 0,
            t_w = NULL, t_g = NULL, t_max_t = NULL, t_min_t = NULL, t_rr = NULL
        WHERE station_id = $1
    `, [station.id]);  // ← FIX: use station.id
}

const getCard = (a) => {
    const directions = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];
    return directions[Math.round(a / 22.5) % 16];
};

// Ecowitt environment values: outdoor → indoor → average of channel sensors → last known.
// Outdoor values are used unchanged whenever the station reports them.
function resolveEnvReadings(d, lastGood) {
    const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
    const pickFirst = (...vals) => vals.find(v => v !== null) ?? null;
    const channels = Object.values(d.ch_aisle || {});
    const channelAvg = (key) => {
        const xs = channels.map(c => num(c && c[key] && c[key].value)).filter(v => v !== null);
        return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
    };

    const tempF = pickFirst(
        num(d.outdoor?.temperature?.value), num(d.indoor?.temperature?.value),
        channelAvg('temperature'), lastGood?.tempF ?? null
    );
    const humidity = pickFirst(
        num(d.outdoor?.humidity?.value), num(d.indoor?.humidity?.value),
        channelAvg('humidity'), lastGood?.humidity ?? null
    );
    let dewF = pickFirst(
        num(d.outdoor?.dew_point?.value), num(d.indoor?.dew_point?.value), lastGood?.dewF ?? null
    );

    // Dew point from temperature and humidity (Magnus formula) when the station doesn't report one.
    if (dewF === null && tempF !== null && humidity !== null) {
        const tC = (tempF - 32) * 5 / 9;
        const a = 17.62, b = 243.12;
        const g = Math.log(Math.max(humidity, 1) / 100) + (a * tC) / (b + tC);
        dewF = (b * g / (a - g)) * 9 / 5 + 32;
    }

    // Pressure: sensor → last known → standard sea-level 29.92 inHg (for stations with no barometer).
    const pressInHg = pickFirst(num(d.pressure?.relative?.value), lastGood?.pressInHg ?? null) ?? 29.92;

    return {
        tempF: tempF ?? 0,
        humidity: humidity ?? 0,
        dewF: dewF ?? tempF ?? 0,
        pressInHg,
    };
}

function calculateRealFeel(tempC, humidity) {
    const T = (tempC * 9/5) + 32;
    const R = humidity;
    let hi = 0.5 * (T + 61.0 + ((T - 68.0) * 1.2) + (R * 0.094));
    if (hi > 79) {
        hi = -42.379 + 2.04901523*T + 10.14333127*R - 0.22475541*T*R - 0.00683783*T*T - 0.05481717*R*R + 0.00122874*T*T*R + 0.00085282*T*R*R - 0.00000199*T*T*R*R;
    }
    return parseFloat(((hi - 32) * 5 / 9).toFixed(1));
}


/**
 * PROCESS RAIN LOGIC
 * Handles active tips and peak buffering. 
 * Decay is now handled externally by the Cron.
 */

 function processRainLogic(buf, newDailyInches, observationTimeMs, isCron = false) {
     // Only the cron advances the durable rain baseline. The timestamp is the
    // station/API observation time, never the time at which the cron arrived.
    if (!isCron) {
        return buf; 
    }
    const observationTime = Number(observationTimeMs);
    if (!Number.isFinite(newDailyInches) || !Number.isFinite(observationTime) || observationTime <= 0) {
        throw new Error('Missing or invalid rain observation timestamp');
    }
    
    if (buf.lastRainRaw === null) {
        buf.lastRainRaw = newDailyInches;
        buf.lastRainTime = observationTime;
        return buf;
    }

    // The provider can return the same observation more than once. It is not
    // a new measurement, so it must not create another rain-rate calculation.
    if (observationTime <= buf.lastRainTime) return buf;

    // --- MIDNIGHT RESET FIX ---
    // If the API resets the daily total back to 0 (or a lower number)
    if (newDailyInches < buf.lastRainRaw) {
        buf.lastRainRaw = newDailyInches;
        buf.lastRainTime = observationTime;
        buf.lastCalculatedRate = 0;
        return buf;    // Exit without calculating a rate
    }
    // --------------------------

    const deltaRain = newDailyInches - buf.lastRainRaw;

        if (deltaRain > 0.0001) { 
        let timeSinceLastTipSec = (observationTime - buf.lastRainTime) / 1000;

        // Fresh event: if gap > 5 min, treat as new rain (60 sec baseline)
        if (timeSinceLastTipSec > 300) {
            timeSinceLastTipSec = 60;
        }

        const effectiveTime = Math.max(timeSinceLastTipSec, 60);
        
        buf.lastCalculatedRate = deltaRain * (3600 / effectiveTime);
        
        buf.lastRainRaw = newDailyInches;
        buf.lastRainTime = observationTime; 
    }


    if (buf.lastCalculatedRate > (buf.bufRR || 0)) { 
        buf.bufRR = buf.lastCalculatedRate; 
        buf.tRR = new Date(observationTime).toISOString(); 
    }
    
    return buf;
}


 
// Fix the dangling return and the buffer function
/**
 * 1-MIN CRON: Memory Buffer & Decay Engine
 */

async function bufferOnlyUpdate(station) {
    const now = Date.now();
    const st = stationState[station.id];

    try {
        let apiW, apiG, apiT, dailyRainInches, observationTimeMs, yearlyIn;

        if (station.type === 'ecowitt') {
            const url = `https://api.ecowitt.net/api/v3/device/real_time?application_key=${station.appKey}&api_key=${station.apiKey}&mac=${station.mac}&rainfall_unitid=12`;
            const response = await fetch(url);
            const json = await response.json();
            if (!json.data) throw new Error("Invalid Ecowitt API Response");
            const d = json.data;

            apiW = parseFloat(d.wind.wind_speed.value);
            apiG = parseFloat(d.wind.wind_gust.value);
            apiT = station.indoorFallback ? resolveEnvReadings(d, stationState[station.id].lastEnv).tempF : parseFloat(d.outdoor.temperature.value);
            dailyRainInches = parseFloat(d.rainfall.daily.value) / 25.4;
            yearlyIn = parseFloat(d.rainfall.yearly.value) / 25.4;
            observationTimeMs = Number(d.rainfall.daily.time) * 1000;

        } else if (station.type === 'ambient') {
            const url = `https://api.ambientweather.net/v1/devices?applicationKey=${station.appKey}&apiKey=${station.apiKey}&limit=1`;
            const response = await fetch(url);
            const json = await response.json();
            if (!json || !json[0]) throw new Error("Invalid Ambient API Response");
            const d = json[0].lastData;

            // Use same fallback logic as fetchLiveData
            const tempf = d.tempf !== null && d.tempf !== undefined ? d.tempf : d.tempinf;
            const humidity = d.humidity !== null && d.humidity !== undefined ? d.humidity : d.humidityin;

            apiW = parseFloat(d.windspeedmph);
            apiG = parseFloat(d.windgustmph);
            apiT = parseFloat(tempf);
            dailyRainInches = parseFloat(d.dailyrainin);
            yearlyIn = parseFloat(d.yearlyrainin);
            observationTimeMs = Number(d.dateutc);
        }

        if (!Number.isFinite(observationTimeMs) || observationTimeMs <= 0) {
            throw new Error(`Missing rain observation timestamp [${station.id}]`);
        }
        const currentTimeStamp = new Date(observationTimeMs).toISOString();

        const imdYearlyMm = Math.round(yearlyIn * 2540) / 100;
        const imdDailyMm = Math.round(dailyRainInches * 2540) / 100;
        recordImdCheckpoint(station, imdYearlyMm, imdDailyMm, observationTimeMs)
            .catch(e => console.error(`IMD checkpoint [${station.id}]:`, e.message));
        recordImdCloseSnapshot(station, imdYearlyMm, imdDailyMm, observationTimeMs)
            .catch(e => console.error(`IMD close snapshot [${station.id}]:`, e.message));

        let buf = await loadBufferState(station);
        // After the midnight close has removed yesterday's rows, yesterday's peaks
        // must not be carried forward into the new day's buffer.
        const bufTodayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        const bufTodayStartMs = new Date(`${bufTodayStr}T00:00:00+05:30`).getTime();
        const yesterdayLeft = await pool.query(
            `SELECT 1 FROM weather_history WHERE station_id = $1 AND time < $2 LIMIT 1`,
            [station.id, new Date(bufTodayStartMs).toISOString()]
        );
        if (yesterdayLeft.rows.length === 0) {
            const isStale = (t) => t !== null && t !== undefined && new Date(t).getTime() < bufTodayStartMs;
            if (isStale(buf.tRR))   { buf.bufRR = 0;    buf.tRR = null; }
            if (isStale(buf.tMaxT)) { buf.bufMaxT = -999; buf.tMaxT = null; }
            if (isStale(buf.tMinT)) { buf.bufMinT = 999;  buf.tMinT = null; }
            if (isStale(buf.tW))    { buf.bufW = 0;     buf.tW = null; }
            if (isStale(buf.tG))    { buf.bufG = 0;     buf.tG = null; }
        }

        // 1. Calculate RR from the provider's observation interval, not cron timing.
        //    processRainLogic performs the zeroing, only after the snap above succeeded.
        buf = processRainLogic(buf, dailyRainInches, observationTimeMs, true);

        // Zero out rain rate if no rain for 5+ minutes
        const secondsSinceLastTip = (now - buf.lastRainTime) / 1000;
        if (secondsSinceLastTip > 300) {  // > 5 minutes
            buf.lastCalculatedRate = 0;
        }

        // 2. Wind & temp peak buffering
        if (buf.tW === null || apiW > buf.bufW) { buf.bufW = apiW; buf.tW = currentTimeStamp; }
        if (buf.tG === null || apiG > buf.bufG) { buf.bufG = apiG; buf.tG = currentTimeStamp; }
        if (buf.tMaxT === null || apiT > buf.bufMaxT) { buf.bufMaxT = apiT; buf.tMaxT = currentTimeStamp; }
        if (buf.tMinT === null || apiT < buf.bufMinT) { buf.bufMinT = apiT; buf.tMinT = currentTimeStamp; }

        await saveBufferState(station, buf);

        // Store one point per cron minute solely for rainfall spells. This is
        // intentionally separate from weather_history, which is written by
        // the 10-minute archive flow and must not decide spell boundaries.
        await ensureRainStatisticsTables();
        await pool.query(`
            INSERT INTO rain_spell_samples (station_id, sample_time, daily_rain_mm, rain_rate_mmh)
            VALUES ($1, date_trunc('minute', NOW()), $2, $3)
            ON CONFLICT (station_id, sample_time) DO UPDATE SET
                daily_rain_mm = EXCLUDED.daily_rain_mm,
                rain_rate_mmh = EXCLUDED.rain_rate_mmh
        `, [
            station.id,
            Math.max(0, dailyRainInches * 25.4),
            Math.max(0, Number(buf.lastCalculatedRate) * 25.4 || 0)
        ]);

        st.lastFetchTime = now;
        return { ok: true, buffered: true, station: station.id, currentRate: buf.lastCalculatedRate };

    } catch (e) {
        console.error(`Cron Buffer Error [${station.id}]:`, e.message);
        return { error: e.message };
    }
}


// ── IMD 08:30 → 08:30 IST RAINFALL ──────────────────────────────
// A checkpoint is the provider's yearly rain counter (mm) taken at the first
// reading on/after 08:30 IST. A day's IMD total is the difference between two
// consecutive checkpoints. Nothing here touches the existing 24H/NEM/SWM logic.
const IMD_CHECKPOINT_MIN = 8 * 60 + 30;
const IMD_ACCEPT_WINDOW_MS = 45 * 60 * 1000;   // first reading must arrive within 45 min of 08:30
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const IMD_YEARLY_COUNTER_CAP_MM = 6000;
const IMD_CLOSE_CAPTURE_MIN = 23 * 60 + 55;    // retain the latest source reading before midnight

let imdTablesReady = null;
function ensureImdTables() {
    if (!imdTablesReady) {
        imdTablesReady = pool.query(`
            CREATE TABLE IF NOT EXISTS imd_rain_checkpoints (
                station_id    TEXT          NOT NULL,
                window_date   DATE          NOT NULL,
                checkpoint_at TIMESTAMPTZ   NOT NULL,
                yearly_mm     NUMERIC(10,2) NOT NULL,
                PRIMARY KEY (station_id, window_date)
            );
            CREATE TABLE IF NOT EXISTS imd_rain_daily (
                station_id  TEXT          NOT NULL,
                window_date DATE          NOT NULL,
                total_mm    NUMERIC(10,2) NOT NULL,
                PRIMARY KEY (station_id, window_date)
            );
            CREATE TABLE IF NOT EXISTS imd_rain_daily_snapshots (
                station_id   TEXT          NOT NULL,
                snapshot_date DATE         NOT NULL,
                snapshot_kind TEXT          NOT NULL,
                daily_mm      NUMERIC(10,2) NOT NULL,
                observed_at   TIMESTAMPTZ   NOT NULL,
                PRIMARY KEY (station_id, snapshot_date, snapshot_kind)
            );
        `).catch(err => { imdTablesReady = null; throw err; });
    }
    return imdTablesReady;
}

// Daily spell summaries are kept independently from weather_history. The raw
// history is intentionally cleared after the midnight archive, but these
// records preserve the day's rain-event facts for later analysis.
let rainStatisticsTablesReady = null;
function ensureRainStatisticsTables() {
    if (!rainStatisticsTablesReady) {
        rainStatisticsTablesReady = pool.query(`
            CREATE TABLE IF NOT EXISTS rain_daily_statistics (
                station_id              TEXT        NOT NULL,
                record_date             DATE        NOT NULL,
                spell_count             INTEGER     NOT NULL DEFAULT 0,
                longest_spell_minutes    INTEGER     NOT NULL DEFAULT 0,
                longest_spell_total_mm   NUMERIC(10,2) NOT NULL DEFAULT 0,
                strongest_spell_peak_mmh NUMERIC(10,2) NOT NULL DEFAULT 0,
                strongest_spell_total_mm NUMERIC(10,2) NOT NULL DEFAULT 0,
                PRIMARY KEY (station_id, record_date)
            );
            CREATE TABLE IF NOT EXISTS rain_spell_samples (
                station_id    TEXT        NOT NULL,
                sample_time   TIMESTAMPTZ NOT NULL,
                daily_rain_mm NUMERIC(10,2) NOT NULL,
                rain_rate_mmh NUMERIC(10,2) NOT NULL DEFAULT 0,
                PRIMARY KEY (station_id, sample_time)
            );
        `).catch(err => { rainStatisticsTablesReady = null; throw err; });
    }
    return rainStatisticsTablesReady;
}

function shiftIstDate(dateStr, days) {
    const d = new Date(dateStr + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

// Checkpoints are labelled with the IST date on which their 08:30 window starts.
function imdWindowDateOf(ms) {
    const ist = new Date(ms + IST_OFFSET_MS);
    const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
    const day = ist.toISOString().slice(0, 10);
    return mins < IMD_CHECKPOINT_MIN ? shiftIstDate(day, -1) : day;
}

function imdCheckpointMs(windowDate) {
    return new Date(`${windowDate}T08:30:00+05:30`).getTime();
}

// If the counter went backwards (new year / device reset), the amount since
// the reset is the counter value itself.
function imdDelta(startMm, endMm) {
    const v = endMm >= startMm ? endMm - startMm : endMm;
    return Math.round(v * 100) / 100;
}

function isImdYearlyCounterCapped(yearlyMm) {
    return Number.isFinite(yearlyMm) && yearlyMm >= IMD_YEARLY_COUNTER_CAP_MM - 0.01;
}

function imdDailyDelta(startMm, closeMm, nextMorningMm) {
    const beforeMidnight = Math.max(0, closeMm - startMm);
    return Math.round((beforeMidnight + Math.max(0, nextMorningMm)) * 100) / 100;
}

async function recordImdCloseSnapshot(station, yearlyMm, dailyMm, observationMs) {
    if (!isImdYearlyCounterCapped(yearlyMm) || !Number.isFinite(dailyMm) || !Number.isFinite(observationMs)) return;
    const ist = new Date(observationMs + IST_OFFSET_MS);
    const minutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();
    if (minutes < IMD_CLOSE_CAPTURE_MIN || minutes >= 24 * 60) return;

    await ensureImdTables();
    const snapshotDate = ist.toISOString().slice(0, 10);
    await pool.query(
        `INSERT INTO imd_rain_daily_snapshots (station_id, snapshot_date, snapshot_kind, daily_mm, observed_at)
         VALUES ($1, $2::date, 'close', $3, $4::timestamptz)
         ON CONFLICT (station_id, snapshot_date, snapshot_kind) DO UPDATE
         SET daily_mm = EXCLUDED.daily_mm, observed_at = EXCLUDED.observed_at
         WHERE EXCLUDED.observed_at > imd_rain_daily_snapshots.observed_at`,
        [station.id, snapshotDate, dailyMm, new Date(observationMs).toISOString()]
    );
}

async function recordImdCheckpoint(station, yearlyMm, dailyMm, observationMs) {
    if (!Number.isFinite(yearlyMm) || !Number.isFinite(dailyMm) || !Number.isFinite(observationMs)) return;
    const st = stationState[station.id];
    const windowDate = imdWindowDateOf(observationMs);
    if (st.imdRecordedWindow === windowDate) return;          // already done this window

    const startMs = imdCheckpointMs(windowDate);
    if (observationMs - startMs > IMD_ACCEPT_WINDOW_MS) return; // missed the 08:30 reading

    await ensureImdTables();
    await pool.query(
        `INSERT INTO imd_rain_checkpoints (station_id, window_date, checkpoint_at, yearly_mm)
         VALUES ($1, $2::date, $3::timestamptz, $4)
         ON CONFLICT (station_id, window_date) DO NOTHING`,
        [station.id, windowDate, new Date(observationMs).toISOString(), yearlyMm]
    );

    const yearlyCounterCapped = isImdYearlyCounterCapped(yearlyMm);
    if (yearlyCounterCapped) {
        await pool.query(
            `INSERT INTO imd_rain_daily_snapshots (station_id, snapshot_date, snapshot_kind, daily_mm, observed_at)
             VALUES ($1, $2::date, 'start', $3, $4::timestamptz)
             ON CONFLICT (station_id, snapshot_date, snapshot_kind) DO NOTHING`,
            [station.id, windowDate, dailyMm, new Date(observationMs).toISOString()]
        );
    }

    const prev = shiftIstDate(windowDate, -1);
    const rows = (await pool.query(
        `SELECT to_char(window_date, 'YYYY-MM-DD') AS d, yearly_mm
         FROM imd_rain_checkpoints
         WHERE station_id = $1 AND window_date IN ($2::date, $3::date)`,
        [station.id, prev, windowDate]
    )).rows;
    const byDate = {};
    rows.forEach(r => { byDate[r.d] = Number(r.yearly_mm); });

    // A normal station uses the yearly counter exactly as before. A capped
    // counter uses its daily value either side of midnight instead.
    if (!yearlyCounterCapped && byDate[prev] !== undefined && byDate[windowDate] !== undefined) {
        await pool.query(
            `INSERT INTO imd_rain_daily (station_id, window_date, total_mm)
             VALUES ($1, $2::date, $3)
             ON CONFLICT (station_id, window_date) DO UPDATE SET total_mm = EXCLUDED.total_mm`,
            [station.id, windowDate, imdDelta(byDate[prev], byDate[windowDate])]
        );
    } else if (yearlyCounterCapped) {
        const dailySnapshots = (await pool.query(
            `SELECT snapshot_kind, daily_mm
             FROM imd_rain_daily_snapshots
             WHERE station_id = $1 AND snapshot_date = $2::date
               AND snapshot_kind IN ('start', 'close')`,
            [station.id, prev]
        )).rows;
        const previous = {};
        dailySnapshots.forEach(row => { previous[row.snapshot_kind] = Number(row.daily_mm); });
        if (Number.isFinite(previous.start) && Number.isFinite(previous.close)) {
            await pool.query(
                `INSERT INTO imd_rain_daily (station_id, window_date, total_mm)
                 VALUES ($1, $2::date, $3)
                 ON CONFLICT (station_id, window_date) DO UPDATE SET total_mm = EXCLUDED.total_mm`,
                [station.id, windowDate, imdDailyDelta(previous.start, previous.close, dailyMm)]
            );
        }
    }

    st.imdRecordedWindow = windowDate;
    st.imdCheckpoint = { windowDate, yearlyMm: byDate[windowDate] !== undefined ? byDate[windowDate] : null };
}

// Live "since 08:30" total for the current IMD day.
// The normal path uses the provider's yearly counter.  Some stations stop that
// counter at 6,000 mm; for those stations, use the separately stored daily
// reading captured at 08:30 instead.
async function getImdLive(station, yearlyMm, dailyMm, nowMs) {
    if (!Number.isFinite(yearlyMm)) return null;
    const st = stationState[station.id];
    const windowDate = imdWindowDateOf(nowMs);

    if (isImdYearlyCounterCapped(yearlyMm)) {
        if (!Number.isFinite(dailyMm)) return null;

        await ensureImdTables();
        const snapshots = await pool.query(
            `SELECT snapshot_kind, daily_mm
             FROM imd_rain_daily_snapshots
             WHERE station_id = $1
               AND snapshot_date = $2::date
               AND snapshot_kind IN ('start', 'close')`,
            [station.id, windowDate]
        );
        const snapshotMm = {};
        snapshots.rows.forEach(row => { snapshotMm[row.snapshot_kind] = Number(row.daily_mm); });
        const startDailyMm = snapshotMm.start;
        const closeDailyMm = snapshotMm.close;
        const currentIstDate = new Date(nowMs + IST_OFFSET_MS).toISOString().slice(0, 10);
        const isAfterMidnight = currentIstDate !== windowDate;

        // Before midnight, the daily counter is continuous from the 08:30
        // snapshot. After its midnight reset, add the captured pre-reset
        // portion to the new day's reading through the next 08:30.
        let total = null;
        if (Number.isFinite(startDailyMm)) {
            total = isAfterMidnight
                ? (Number.isFinite(closeDailyMm)
                    ? imdDailyDelta(startDailyMm, closeDailyMm, dailyMm)
                    : null)
                : Math.round(Math.max(0, dailyMm - startDailyMm) * 100) / 100;
        }
        return {
            total,
            since: new Date(imdCheckpointMs(windowDate)).toISOString(),
            windowDate
        };
    }

    if (!st.imdCheckpoint || st.imdCheckpoint.windowDate !== windowDate || st.imdCheckpoint.yearlyMm === null) {
        await ensureImdTables();
        const r = await pool.query(
            `SELECT yearly_mm FROM imd_rain_checkpoints WHERE station_id = $1 AND window_date = $2::date`,
            [station.id, windowDate]
        );
        st.imdCheckpoint = { windowDate, yearlyMm: r.rows[0] ? Number(r.rows[0].yearly_mm) : null };
    }

    const start = st.imdCheckpoint.yearlyMm;
    return {
        total: start === null ? null : imdDelta(start, yearlyMm),
        since: new Date(imdCheckpointMs(windowDate)).toISOString(),
        windowDate
    };
}

// Samples are recorded by the one-minute buffer cron. A spell only closes
// after fifteen continuous dry minutes; a later wet sample starts a new one.
const RAIN_SPELL_DRY_GAP_MS = 15 * 60 * 1000;

function calculateRainSpellStats(rows, nowMs = Date.now()) {
    const spells = [];
    let active = null;
    let previous = null;

    const closeActiveSpell = () => {
        if (!active) return;
        active.durationMinutes = Math.max(0, Math.round((active.lastWetAt - active.startedAt) / 60000));
        active.totalMm = Math.max(0, Number(active.totalMm.toFixed(2)));
        active.peakRate = Math.max(0, Number(active.peakRate.toFixed(1)));
        spells.push(active);
        active = null;
    };

    for (const point of rows) {
        const at = new Date(point.time).getTime();
        if (!Number.isFinite(at)) continue;
        const cumulative = Number(point.daily);
        const previousCumulative = previous ? Number(previous.daily) : cumulative;
        const increment = Number.isFinite(cumulative) && Number.isFinite(previousCumulative)
            ? Math.max(0, cumulative - previousCumulative) : 0;
        const rate = Math.max(0, Number(point.rate) || 0);
        // A new daily-total increment is the source of truth. The rate is
        // used only for the first minute sample, before a prior cumulative
        // value exists, so a decaying rate can never stretch a spell.
        const isWet = increment > 0.001 || (!previous && rate > 0.001);

        if (isWet) {
            if (active && at - active.lastWetAt > RAIN_SPELL_DRY_GAP_MS) closeActiveSpell();
            if (!active) active = { startedAt: at, lastWetAt: at, totalMm: 0, peakRate: 0, durationMinutes: 0 };
            active.totalMm += increment;
            active.peakRate = Math.max(active.peakRate, rate);
            active.lastWetAt = at;
        } else if (active && at - active.lastWetAt >= RAIN_SPELL_DRY_GAP_MS) {
            closeActiveSpell();
        }
        previous = point;
    }

    // A spell remains live until it has been dry for ten minutes.
    const currentSpell = active && nowMs - active.lastWetAt < RAIN_SPELL_DRY_GAP_MS ? {
        ...active,
        durationMinutes: Math.max(0, Math.round((nowMs - active.startedAt) / 60000)),
        totalMm: Math.max(0, Number(active.totalMm.toFixed(2))),
        peakRate: Math.max(0, Number(active.peakRate.toFixed(1)))
    } : null;
    if (active && !currentSpell) closeActiveSpell();

    const completed = currentSpell ? [...spells, currentSpell] : spells;
    const longest = completed.reduce((best, spell) => !best || spell.durationMinutes > best.durationMinutes ? spell : best, null);
    return {
        spellCount: completed.length,
        currentSpell,
        longestSpell: longest
    };
}

/**
 * MAIN SYNC: Handles Dashboard, 10-Min DB Write, and Midnight Reset
 */
async function syncWithEcowitt(station, forceWrite = false) {
    const now = Date.now();
    const st = stationState[station.id];
    const fmtL = () => new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
    const nowIST = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const todayISTStr = nowIST.toLocaleDateString('en-CA');
    const hour = nowIST.getHours();
    const minute = nowIST.getMinutes();

    // The in-memory copy belongs to one IST day. Discard it when the day changes,
    // so yesterday's peaks cannot carry into today.
    if (st.cachedData && st.cachedData.dayKey !== todayISTStr) {
        st.cachedData = null;
    }

    // Daily extrema live in the database. Refresh them on the same 30-second
    // cadence as the dashboard so a warm visitor cache cannot hide a DB write.
    const shouldRefreshDailyExtremes =
        !st.cachedData ||
        st.dataChangedSinceLastRead ||
        (now - (st.lastDailyExtremesFetchTime || 0) >= 30000);

    // ── FETCH RAW DATA FROM API ──────────────────────────────
    const fetchLiveDataRaw = async () => {
        if (station.type === 'ecowitt') {
            const url = `https://api.ecowitt.net/api/v3/device/real_time?application_key=${station.appKey}&api_key=${station.apiKey}&mac=${station.mac}&rainfall_unitid=12`;
            const response = await fetch(url);
            const json = await response.json();
            if (!json.data) throw new Error("Invalid Ecowitt Response");
            const d = json.data;
            // Stations flagged indoorFallback (Chromepet) use the resolver; all others keep their original reads.
            const env = station.indoorFallback ? resolveEnvReadings(d, st.lastEnv) : null;
            if (env) st.lastEnv = env;
            return {
                tempF:      env ? env.tempF    : parseFloat(d.outdoor.temperature.value),
                dewF:       env ? env.dewF     : parseFloat(d.outdoor.dew_point.value),
                humidity:   env ? env.humidity : (parseFloat(d.outdoor.humidity.value) || 0),
                pressInHg:  env ? env.pressInHg : parseFloat(d.pressure.relative.value),
                windMph:    parseFloat(d.wind.wind_speed.value),
                gustMph:    parseFloat(d.wind.wind_gust.value),
                windDeg:    parseFloat(d.wind.wind_direction.value),
                dailyIn:    parseFloat(d.rainfall.daily.value) / 25.4,
                monthlyIn:  parseFloat(d.rainfall.monthly.value) / 25.4,
                yearlyIn:   parseFloat(d.rainfall.yearly.value) / 25.4,
                solar:      d.solar_and_uvi?.solar?.value || 0,
                uv:         d.solar_and_uvi?.uvi?.value || 0,
                pressRaw:   env ? env.pressInHg : parseFloat(d.pressure.relative.value),
            };
        } else {
    const url = `https://api.ambientweather.net/v1/devices?applicationKey=${station.appKey}&apiKey=${station.apiKey}&limit=1`;
    const response = await fetch(url);
    const json = await response.json();
    if (!json || !json[0]) throw new Error("Invalid Ambient Response");
    const d = json[0].lastData;
    
    // Outdoor sensor fallback to indoor if unavailable
    const tempf = d.tempf !== null && d.tempf !== undefined ? d.tempf : d.tempinf;
    const humidity = d.humidity !== null && d.humidity !== undefined ? d.humidity : d.humidityin;
    const dewPoint = d.dewPoint !== null && d.dewPoint !== undefined ? d.dewPoint : d.dewPointin;
    
    return {
        tempF:      parseFloat(tempf),
        dewF:       parseFloat(dewPoint),
        humidity:   parseFloat(humidity) || 0,
        pressInHg:  parseFloat(d.baromrelin),
        windMph:    parseFloat(d.windspeedmph),
        gustMph:    parseFloat(d.windgustmph),
        windDeg:    parseFloat(d.winddir),
        dailyIn:    parseFloat(d.dailyrainin),
        monthlyIn:  parseFloat(d.monthlyrainin),
        yearlyIn:   parseFloat(d.yearlyrainin),
        solar:      parseFloat(d.solarradiation) || 0,
        uv:         parseFloat(d.uv) || 0,
        pressRaw:   parseFloat(d.baromrelin),
    };
}
    };

    const fetchLiveData = async () => {
        const r = await fetchLiveDataRaw();
        const yearlyMm = Math.round(r.yearlyIn * 2540) / 100;
        const dailyMm = Math.round(r.dailyIn * 2540) / 100;
        st.lastRawYearlyMm = yearlyMm;
        st.lastRawDailyMm = dailyMm;
        recordImdCheckpoint(station, yearlyMm, dailyMm, Date.now())
            .catch(e => console.error(`IMD checkpoint [${station.id}]:`, e.message));
        return r;
    };

    // ── VISITOR PATH (cache < 9 min) ─────────────────────────
    if (!forceWrite && st.cachedData && (now - st.lastFetchTime < 540000) && !shouldRefreshDailyExtremes) {
        try {
            const r = await fetchLiveData();
            const buf = await loadBufferState(station);
            const liveRR = toMillimetresPerHour(buf.lastCalculatedRate);
            const nemMm = await getNEMRainfallMm(station, todayISTStr, r.dailyIn);

            const liveTemp = parseFloat(((r.tempF - 32) * 5 / 9).toFixed(1));
            const liveWind = parseFloat((r.windMph * 1.60934).toFixed(1));
            const liveGust = parseFloat((r.gustMph * 1.60934).toFixed(1));
            const livePress = parseFloat((r.pressInHg * 33.8639).toFixed(1));
            const liveDewC = parseFloat(((r.dewF - 32) * 5 / 9).toFixed(1));

            st.cachedData.temp.current = liveTemp;
            st.cachedData.temp.dew = liveDewC;
            st.cachedData.temp.realFeel = calculateRealFeel(liveTemp, r.humidity);
            st.cachedData.atmo.hum = r.humidity;
            st.cachedData.atmo.press = livePress;
            st.cachedData.wind.speed = liveWind;
            st.cachedData.wind.gust = liveGust;
            st.cachedData.rain.total = Math.round(r.dailyIn * 2540) / 100;
            st.cachedData.rain.rate = liveRR;
            if (nemMm !== null) {
                st.cachedData.rain.seasonLabel = 'NEM';
                st.cachedData.rain.seasonTotal = nemMm;
            }

            const fmtIso = (iso) => iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }) : fmtL();

            if (liveTemp > st.cachedData.temp.max) { st.cachedData.temp.max = liveTemp; st.cachedData.temp.maxTime = fmtL(); }
            if (liveTemp < st.cachedData.temp.min) { st.cachedData.temp.min = liveTemp; st.cachedData.temp.minTime = fmtL(); }
            if (liveWind > st.cachedData.wind.maxS) { st.cachedData.wind.maxS = liveWind; st.cachedData.wind.maxSTime = fmtL(); }
            if (liveGust > st.cachedData.wind.maxG) { st.cachedData.wind.maxG = liveGust; st.cachedData.wind.maxGTime = fmtL(); }
            if (liveRR > st.cachedData.rain.maxR) { st.cachedData.rain.maxR = liveRR; st.cachedData.rain.maxRTime = fmtL(); }

            if (buf.bufMaxT !== -999) { const v = parseFloat(((buf.bufMaxT-32)*5/9).toFixed(1)); if (v > st.cachedData.temp.max) { st.cachedData.temp.max = v; st.cachedData.temp.maxTime = fmtIso(buf.tMaxT); } }
            if (buf.bufMinT !== 999)  { const v = parseFloat(((buf.bufMinT-32)*5/9).toFixed(1)); if (v < st.cachedData.temp.min) { st.cachedData.temp.min = v; st.cachedData.temp.minTime = fmtIso(buf.tMinT); } }
            if (buf.bufW > 0) { const v = parseFloat((buf.bufW*1.60934).toFixed(1)); if (v > st.cachedData.wind.maxS) { st.cachedData.wind.maxS = v; st.cachedData.wind.maxSTime = fmtIso(buf.tW); } }
            if (buf.bufG > 0) { const v = parseFloat((buf.bufG*1.60934).toFixed(1)); if (v > st.cachedData.wind.maxG) { st.cachedData.wind.maxG = v; st.cachedData.wind.maxGTime = fmtIso(buf.tG); } }
            if (buf.bufRR > 0) { const v = parseFloat((buf.bufRR*25.4).toFixed(1)); if (v > st.cachedData.rain.maxR) { st.cachedData.rain.maxR = v; st.cachedData.rain.maxRTime = fmtIso(buf.tRR); } }

            st.cachedData.lastSync = new Date().toISOString();
            st.lastFetchTime = now;
            return st.cachedData;
        } catch (e) {
            console.error(`Visitor Sync Error [${station.id}]:`, e);
            return st.cachedData;
        }
    }

    // ── WRITER PATH ──────────────────────────────────────────
    try {
        let snap;
        let dbWriteSuccess = false;

        if (st.lastDateSeen !== todayISTStr) {
            console.log(`📆 New day [${station.id}] (${todayISTStr}). Clearing cache.`);
            st.cachedData = null;
            st.dataChangedSinceLastRead = true;
            st.lastDateSeen = todayISTStr;
            resetStateBuffers(station);
        }

        const r = await fetchLiveData();
        const nemMm = await getNEMRainfallMm(station, todayISTStr, r.dailyIn);

        const liveTemp  = parseFloat(((r.tempF - 32) * 5 / 9).toFixed(1));
        const liveDewC  = parseFloat(((r.dewF - 32) * 5 / 9).toFixed(1));
        const liveHum   = r.humidity;
        const livePress = parseFloat((r.pressInHg * 33.8639).toFixed(1));
        const liveWind  = parseFloat((r.windMph * 1.60934).toFixed(1));
        const liveGust  = parseFloat((r.gustMph * 1.60934).toFixed(1));

        let writerBuf;
        if (forceWrite) {
            await ensureRainStatisticsTables();
            writerBuf = await loadBufferState(station);
            snap = {
                maxT: writerBuf.bufMaxT, minT: writerBuf.bufMinT,
                w: writerBuf.bufW, g: writerBuf.bufG, rr: writerBuf.bufRR,
                tMaxT: writerBuf.tMaxT, tMinT: writerBuf.tMinT,
                tW: writerBuf.tW, tG: writerBuf.tG, tRR: writerBuf.tRR
            };

            const client = await pool.connect();
try {
    await client.query('BEGIN');

    const checkStart = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const checkEnd   = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    const dupCheck   = await client.query(`
        SELECT 1 FROM weather_history 
        WHERE station_id = $1 AND time BETWEEN $2 AND $3 LIMIT 1
    `, [station.id, checkStart, checkEnd]);

    if (!(hour === 0 && minute < 5) && dupCheck.rows.length > 0) {
        console.log(`⚠️ Duplicate skipped [${station.id}]`);
        await client.query('ROLLBACK');
        dbWriteSuccess = true;
        client.release();
        return st.cachedData;
    }

    let timeSql = 'NOW()';
    if (hour === 0 && minute < 5) {
        timeSql = "(date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata') - INTERVAL '1 second'";
    }

    const dbMaxT = snap.maxT === -999 ? r.tempF   : snap.maxT;
    const dbMinT = snap.minT ===  999 ? r.tempF   : snap.minT;
    const dbW    = snap.tW   === null  ? r.windMph : snap.w;
    const dbG    = snap.tG   === null  ? r.gustMph : snap.g;
    const dbRR   = snap.rr || 0;

    // At midnight the API resets daily rain to 0.
    // Use buffer's last known rain value if it's higher than what API returned.
    const dbDailyIn = (hour === 0 && minute < 5 && writerBuf.lastRainRaw !== null && writerBuf.lastRainRaw > r.dailyIn)
    ? writerBuf.lastRainRaw
    : r.dailyIn;


    if (isNaN(r.tempF) || isNaN(dbMaxT) || isNaN(dbMinT) || isNaN(dbW) || isNaN(dbG) || !Number.isFinite(dbDailyIn) || !Number.isFinite(dbRR)) {
    console.error(`Bad reading — skipping insert [${station.id}]`, { tempF: r.tempF, dbMaxT, dbMinT, dbW, dbG });
    await client.query('ROLLBACK');
    client.release();
    return st.cachedData;
    }
    const liveHum = r.humidity;
    await client.query(`
        INSERT INTO weather_history 
        (station_id, time, temp_f, temp_min_f, temp_current_f, humidity,
         wind_speed_mph, wind_gust_mph, rain_rate_in, daily_rain_in,
         max_w_time, max_t_time, min_t_time, max_r_time, max_g_time,
         solar_radiation, press_rel)
        VALUES ($1, ${timeSql}, $2, $3, $4, $5, $6, $7, $8, $9,
                $10, $11, $12, $13, $14, $15, $16)
    `, [
        station.id,
        dbMaxT, dbMinT, r.tempF, liveHum, dbW, dbG, dbRR, dbDailyIn,
        snap.tW    || new Date().toISOString(),
        snap.tMaxT || new Date().toISOString(),
        snap.tMinT || new Date().toISOString(),
        snap.tRR   || new Date().toISOString(),
        snap.tG    || new Date().toISOString(),
        r.solar, r.pressRaw
    ]);

    // Midnight rollup — runs INSIDE transaction
    let didRollup = false;
    if (hour === 0 && minute < 30 && st.lastArchivedDate !== todayISTStr) {
        // Calculate completed spells from the one-minute sample timeline,
        // then preserve them before pruning yesterday's minute samples.
        const spellRows = (await client.query(`
            SELECT sample_time, daily_rain_mm, rain_rate_mmh
            FROM rain_spell_samples
            WHERE station_id = $1
              AND (sample_time AT TIME ZONE 'Asia/Kolkata')::date < $2::date
            ORDER BY sample_time ASC
        `, [station.id, todayISTStr])).rows;
        const spellDays = new Map();
        spellRows.forEach(row => {
            const recordDate = new Date(row.sample_time).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
            if (!spellDays.has(recordDate)) spellDays.set(recordDate, []);
            spellDays.get(recordDate).push({
                time: row.sample_time,
                daily: Number(row.daily_rain_mm),
                rate: Math.max(0, Number(row.rain_rate_mmh) || 0)
            });
        });
        for (const [recordDate, points] of spellDays) {
            const spellStats = calculateRainSpellStats(points, new Date(`${recordDate}T23:59:59+05:30`).getTime());
            const longest = spellStats.longestSpell || {};
            await client.query(`
                INSERT INTO rain_daily_statistics
                    (station_id, record_date, spell_count, longest_spell_minutes,
                     longest_spell_total_mm)
                VALUES ($1, $2::date, $3, $4, $5)
                ON CONFLICT (station_id, record_date) DO UPDATE SET
                    spell_count = EXCLUDED.spell_count,
                    longest_spell_minutes = EXCLUDED.longest_spell_minutes,
                    longest_spell_total_mm = EXCLUDED.longest_spell_total_mm
            `, [
                station.id, recordDate, spellStats.spellCount,
                longest.durationMinutes || 0, longest.totalMm || 0
            ]);
        }

        await client.query(`
            INSERT INTO daily_max_records 
                (station_id, record_date, max_temp_c, min_temp_c, max_wind_kmh, max_gust_kmh, total_rain_mm)
            SELECT 
                station_id,
                (time AT TIME ZONE 'Asia/Kolkata')::date,
                MAX((temp_f - 32) * 5/9) FILTER (WHERE temp_f::text <> 'NaN'),
                MIN((temp_min_f - 32) * 5/9) FILTER (WHERE temp_min_f::text <> 'NaN'),
                MAX(wind_speed_mph * 1.60934) FILTER (WHERE wind_speed_mph::text <> 'NaN'),
                MAX(wind_gust_mph * 1.60934) FILTER (WHERE wind_gust_mph::text <> 'NaN'),
                MAX(daily_rain_in * 25.4) FILTER (WHERE daily_rain_in::text <> 'NaN')
            FROM weather_history
            WHERE station_id = $1
              AND (time AT TIME ZONE 'Asia/Kolkata')::date < $2::date
            GROUP BY station_id, (time AT TIME ZONE 'Asia/Kolkata')::date
            ON CONFLICT (station_id, record_date) DO UPDATE SET
                max_temp_c=EXCLUDED.max_temp_c, min_temp_c=EXCLUDED.min_temp_c,
                max_wind_kmh=EXCLUDED.max_wind_kmh, max_gust_kmh=EXCLUDED.max_gust_kmh,
                total_rain_mm=EXCLUDED.total_rain_mm
        `, [station.id, todayISTStr]);

        await client.query(`
            DELETE FROM weather_history 
            WHERE station_id = $1 
              AND (time AT TIME ZONE 'Asia/Kolkata')::date < $2::date
        `, [station.id, todayISTStr]);

        await client.query(`
            DELETE FROM rain_spell_samples
            WHERE station_id = $1
              AND (sample_time AT TIME ZONE 'Asia/Kolkata')::date < $2::date
        `, [station.id, todayISTStr]);

        // Buffer reset inside the same transaction, so it only happens with the rollup.
        await client.query(`
            UPDATE buffer_state SET
                buf_w = 0, buf_g = 0, buf_max_t = -999, buf_min_t = 999, buf_rr = 0,
                t_w = NULL, t_g = NULL, t_max_t = NULL, t_min_t = NULL, t_rr = NULL
            WHERE station_id = $1
        `, [station.id]);

        if (station.id === 'kknagar') {
            await maintainKKNagarHistoricalRainfall(client, todayISTStr);
        }

        didRollup = true;
    }

    // Single COMMIT covers everything
    await client.query('COMMIT');

    // Update in-memory state ONLY after confirmed commit
    if (didRollup) {
        st.lastArchivedDate = todayISTStr;
        st.cachedData = null;
        resetStateBuffers(station);
        await resetBufferPeaksDB(station);  // ← ADD THIS
        snap=undefined;
        console.log(`✅ Midnight rollup complete [${station.id}]`);
    }


    st.dataChangedSinceLastRead = true;
    dbWriteSuccess = true;

} catch (err) {
    await client.query('ROLLBACK');
    console.error(`CRITICAL: DB Write Failed [${station.id}]`, err);
} finally { client.release(); }

        }

        // Load max/min from DB if data changed
        let tempRate = st.cachedData?.temp?.rate || 0;
        let humRate  = st.cachedData?.atmo?.hTrend || 0;
        let pressRate = st.cachedData?.atmo?.pTrend || 0;
        let mx_t = -999, mn_t = 999, mx_w = 0, mx_g = 0, mx_r = 0;
        let mx_t_time = null, mn_t_time = null, mx_w_t = null, mx_g_t = null, mx_r_t = null;

        if (shouldRefreshDailyExtremes) {
            try {
                const historyRes = await pool.query(`
                    SELECT * FROM weather_history
                    WHERE station_id = $1
                      AND (time AT TIME ZONE 'Asia/Kolkata')::date = $2::date
                    ORDER BY time ASC
                `, [station.id, todayISTStr]);

                let pastRecord = null;
                const oneHourAgo = Date.now() - 3600000;
                let closestDiff = Infinity;

                historyRes.rows.forEach(row => {
                    const fmt = (iso) => new Date(iso || row.time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
                    const r_max_t = parseFloat(((row.temp_f - 32) * 5/9).toFixed(1));
                    const r_min_t = parseFloat(((row.temp_min_f - 32) * 5/9).toFixed(1));
                    const r_w    = parseFloat((row.wind_speed_mph * 1.60934).toFixed(1));
                    const r_g    = parseFloat((row.wind_gust_mph * 1.60934).toFixed(1));
                    const r_rr   = parseFloat((row.rain_rate_in * 25.4).toFixed(1));

                    if (r_max_t > mx_t) { mx_t = r_max_t; mx_t_time = fmt(row.max_t_time); }
                    if (r_min_t < mn_t) { mn_t = r_min_t; mn_t_time = fmt(row.min_t_time); }
                    if (r_w > mx_w)     { mx_w = r_w;     mx_w_t    = fmt(row.max_w_time); }
                    if (r_g > mx_g)     { mx_g = r_g;     mx_g_t    = fmt(row.max_g_time); }
                    if (r_rr > mx_r)    { mx_r = r_rr;    mx_r_t    = fmt(row.max_r_time); }

                    const diff = Math.abs(new Date(row.time).getTime() - oneHourAgo);
                    if (diff < closestDiff) { closestDiff = diff; pastRecord = row; }
                });

                if (!pastRecord && historyRes.rows.length > 0) pastRecord = historyRes.rows[0];

                if (pastRecord) {
                    const pastTempF = pastRecord.temp_current_f != null ? pastRecord.temp_current_f : pastRecord.temp_f;
                    const pastTemp = parseFloat(((pastTempF - 32) * 5/9).toFixed(1));
                    const timeWindowHours = (Date.now() - new Date(pastRecord.time).getTime()) / 3600000;
                    tempRate  = parseFloat(((liveTemp - pastTemp) / timeWindowHours).toFixed(1));
                    humRate   = parseFloat((liveHum - pastRecord.humidity).toFixed(1));
                    if (pastRecord.press_rel) {
                        pressRate = parseFloat((livePress - parseFloat((pastRecord.press_rel * 33.8639).toFixed(1))).toFixed(1));
                    }
                }
                st.dataChangedSinceLastRead = false;
                st.lastDailyExtremesFetchTime = now;
            } catch (dbError) { console.error("DB Prep Error:", dbError); }
        }

        const writerBufForRR = await loadBufferState(station);
        const liveRR = toMillimetresPerHour(writerBufForRR.lastCalculatedRate);

        const fmtIso = (iso) => iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }) : fmtL();

        if (mx_t === -999) { mx_t = liveTemp; mx_t_time = fmtL(); }
        if (mn_t ===  999) { mn_t = liveTemp; mn_t_time = fmtL(); }
        if (mx_w ===    0) { mx_w = liveWind; mx_w_t    = fmtL(); }
        if (mx_g ===    0) { mx_g = liveGust; mx_g_t    = fmtL(); }
        if (mx_r ===    0) { mx_r = liveRR;   mx_r_t    = fmtL(); }

        if (liveTemp > mx_t) { mx_t = liveTemp; mx_t_time = fmtL(); }
        if (liveTemp < mn_t) { mn_t = liveTemp; mn_t_time = fmtL(); }
        if (liveWind > mx_w) { mx_w = liveWind; mx_w_t    = fmtL(); }
        if (liveGust > mx_g) { mx_g = liveGust; mx_g_t    = fmtL(); }
        if (liveRR   > mx_r) { mx_r = liveRR;   mx_r_t    = fmtL(); }

        // Merge database, cache, and cron buffer peaks before rebuilding the
        // response. This guarantees a visitor refresh cannot downgrade Max RR.
        const cachedRainPeak = st.cachedData?.rain?.maxR || 0;
        const cachedRainPeakTime = st.cachedData?.rain?.maxRTime || null;
        let resolvedRainPeak = keepHigherRainPeak(mx_r, mx_r_t, cachedRainPeak, cachedRainPeakTime);
        resolvedRainPeak = keepHigherRainPeak(
            resolvedRainPeak.value,
            resolvedRainPeak.time,
            toMillimetresPerHour(writerBufForRR.bufRR),
            fmtIso(writerBufForRR.tRR)
        );
        mx_r = resolvedRainPeak.value;
        mx_r_t = resolvedRainPeak.time;

        const source = (forceWrite && typeof snap !== 'undefined') ? snap : {
            maxT: writerBufForRR.bufMaxT, minT: writerBufForRR.bufMinT,
            w: writerBufForRR.bufW, g: writerBufForRR.bufG, rr: writerBufForRR.bufRR,
            tMaxT: writerBufForRR.tMaxT, tMinT: writerBufForRR.tMinT,
            tW: writerBufForRR.tW, tG: writerBufForRR.tG, tRR: writerBufForRR.tRR
        };
        if (source.maxT !== -999 && source.maxT !== undefined) { const v = parseFloat(((source.maxT-32)*5/9).toFixed(1)); if (v > mx_t) { mx_t = v; mx_t_time = fmtIso(source.tMaxT); } }
        if (source.minT !==  999 && source.minT !== undefined) { const v = parseFloat(((source.minT-32)*5/9).toFixed(1)); if (v < mn_t) { mn_t = v; mn_t_time = fmtIso(source.tMinT); } }
        if (source.w > 0) { const v = parseFloat((source.w*1.60934).toFixed(1)); if (v > mx_w) { mx_w = v; mx_w_t = fmtIso(source.tW); } }
        if (source.g > 0) { const v = parseFloat((source.g*1.60934).toFixed(1)); if (v > mx_g) { mx_g = v; mx_g_t = fmtIso(source.tG); } }
        if (source.rr > 0) { const v = parseFloat((source.rr*25.4).toFixed(1)); if (v > mx_r) { mx_r = v; mx_r_t = fmtIso(source.tRR); } }

        st.cachedData = {
            dayKey: todayISTStr,
            temp: { current: liveTemp, max: mx_t, maxTime: mx_t_time, min: mn_t, minTime: mn_t_time, realFeel: calculateRealFeel(liveTemp, liveHum), rate: tempRate, dew: liveDewC },
            atmo: { hum: liveHum, hTrend: humRate, press: livePress, pTrend: pressRate, sol: r.solar, uv: r.uv },
            wind: { speed: liveWind, gust: liveGust, maxS: mx_w, maxSTime: mx_w_t, maxG: mx_g, maxGTime: mx_g_t, deg: r.windDeg, card: getCard(r.windDeg) },
            rain: (() => {
    let yearlyMm = Math.round((Math.round(r.yearlyIn * 2540) / 100 +
    (station.id === 'kknagar' ? 479.5 :
     station.id === 'ayyapakkam' ? 257.02 : 0)) * 100) / 100;

    const swmBaseline = {
        kknagar: 519.7,
        ayyapakkam: 642.3,
        neelangarai: 410.1,
        sanatorium: 405.2,
        annanagar: 0,
        chromepet: 0
    };

    const yearlyBaseline = {
        kknagar: 214.4,
        ayyapakkam: 547.37,
        neelangarai: 593.6,
        sanatorium: 529.3,
        annanagar: 0,
        chromepet: 0
    };

    // SWM = station SWM baseline + raw yearly API rainfall - station yearly baseline.
    // This is independent from, and does not modify, the existing yearlyMm calculation above.
    const rawYearlyMm = Math.round(r.yearlyIn * 2540) / 100;
    const swmMm = Math.round((swmBaseline[station.id] + rawYearlyMm - yearlyBaseline[station.id]) * 100) / 100;

    // KK Nagar correction: Add 5.5mm preset to monthly (this month only - will be removed on Nov 1st)
    const kknagar_monthly_adjusted = station.id === 'kknagar' 
        ? Math.round(r.monthlyIn * 2540) / 100 + 0.0 
        : Math.round(r.monthlyIn * 2540) / 100;
    
    return {
    total:   Math.round(r.dailyIn  * 2540) / 100,
    rate:    liveRR,
    maxR:    mx_r,
    maxRTime: mx_r_t,
    monthly: kknagar_monthly_adjusted,
    swm:     swmMm,
    seasonLabel: nemMm !== null ? 'NEM' : 'SWM',
    seasonTotal: nemMm !== null ? nemMm : swmMm,
    yearly:  yearlyMm,
};
})(),
            lastSync: new Date().toISOString()
        };

        if (forceWrite && dbWriteSuccess) await resetBufferPeaksDB(station);

        st.lastFetchTime = now;
        return st.cachedData;

    } catch (e) {
        console.error(`Sync Error [${station.id}]:`, e);
        return st.cachedData;
    }
}
async function getWeatherSummary(station) {
    const st = stationState[station.id];
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    if (st.summaryCache && st.lastSummaryFetchDate === today) return st.summaryCache;
    try {
        const res = await pool.query(
            `SELECT * FROM daily_max_records
             WHERE station_id = $1
               AND (max_temp_c IS NOT NULL OR record_date < $2::date)
             ORDER BY record_date DESC`,
            [station.id, today]
        );
        const formatted = res.rows.reduce((acc, row) => {
            const mY = new Date(row.record_date).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
            if (!acc[mY]) acc[mY] = [];
            acc[mY].push(row);
            return acc;
        }, {});
        st.summaryCache = formatted;
        st.lastSummaryFetchDate = today;
        return formatted;
    } catch (err) { return { error: err.message }; }
}

// Lightweight rain-only snapshot for visible dashboards. It reads the durable
// cron buffer and today's stored peak, never the weather-provider API.
async function getRainStatus(station) {
    const st = stationState[station.id];
    const now = Date.now();
    if (st.rainStatusCache && now - st.rainStatusCacheAt < 4000) return st.rainStatusCache;
    if (st.rainStatusPromise) return st.rainStatusPromise;

    st.rainStatusPromise = (async () => {
        const todayISTStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        const [buffer, historyRes] = await Promise.all([
            loadBufferState(station),
            pool.query(`
                SELECT rain_rate_in, max_r_time
                FROM weather_history
                WHERE station_id = $1
                  AND (time AT TIME ZONE 'Asia/Kolkata')::date = $2::date
                  AND rain_rate_in IS NOT NULL
                ORDER BY rain_rate_in DESC, time ASC
                LIMIT 1
            `, [station.id, todayISTStr])
        ]);

        const formatTime = (iso) => iso ? new Date(iso).toLocaleTimeString('en-IN', {
            hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata'
        }) : null;
        const currentRate = toMillimetresPerHour(buffer.lastCalculatedRate);
        const dbPeak = historyRes.rows[0];
        const sameDayCache = st.cachedData && st.cachedData.dayKey === todayISTStr ? st.cachedData : null;
        let peak = keepHigherRainPeak(0, null, toMillimetresPerHour(dbPeak?.rain_rate_in), formatTime(dbPeak?.max_r_time));
        peak = keepHigherRainPeak(peak.value, peak.time, sameDayCache?.rain?.maxR, sameDayCache?.rain?.maxRTime);
        peak = keepHigherRainPeak(peak.value, peak.time, toMillimetresPerHour(buffer.bufRR), formatTime(buffer.tRR));
        peak = keepHigherRainPeak(peak.value, peak.time, currentRate, null);

        const status = { rate: currentRate, maxRate: peak.value, maxRateTime: peak.time, lastSync: new Date().toISOString() };
        st.rainStatusCache = status;
        st.rainStatusCacheAt = Date.now();
        return status;
    })();

    try {
        return await st.rainStatusPromise;
    } finally {
        st.rainStatusPromise = null;
    }
}

// Routes

/**
 * ROUTES
 */

function getStation(req) {
    const id = req.query.station || 'kknagar';
    return STATIONS[id] || STATIONS.kknagar;
}

app.get("/weather", async (req, res) => {
    const s = getStation(req);
    const data = await syncWithEcowitt(s, false);
    if (data && data.rain) {
        try {
            data.rain.imd = await getImdLive(
                s,
                stationState[s.id].lastRawYearlyMm,
                stationState[s.id].lastRawDailyMm,
                Date.now()
            );
        } catch (e) {
            console.error(`IMD live [${s.id}]:`, e.message);
            data.rain.imd = null;
        }
    }
    res.json(data);
});

app.get("/api/rain-status", async (req, res) => {
    const s = getStation(req);
    res.set('Cache-Control', 'no-store, max-age=0');
    try {
        res.json(await getRainStatus(s));
    } catch (error) {
        console.error(`Rain status unavailable [${s.id}]:`, error.message);
        res.status(503).json({ error: 'Rain status temporarily unavailable' });
    }
});

app.get("/api/rain-focus", async (req, res) => {
    const s = getStation(req);
    try {
        await Promise.all([ensureImdTables(), ensureRainStatisticsTables()]);
        const rows = (await pool.query(`SELECT time, daily_rain_in, rain_rate_in FROM weather_history WHERE station_id=$1 AND time >= NOW()-INTERVAL '27 hours' ORDER BY time ASC`, [s.id])).rows.map(r => ({ time:new Date(r.time), daily:Number(r.daily_rain_in)*25.4, rate:Math.max(0,Number(r.rain_rate_in)*25.4||0) }));
        const key = d => d.toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
        const rolling = rows.map((end,j) => { let i=j-1; while(i>=0 && end.time-rows[i].time<3600000)i--; if(i<0)return null; const start=rows[i]; let amount=key(start.time)===key(end.time)?end.daily-start.daily:(Math.max(...rows.slice(i,j+1).filter(x=>key(x.time)===key(start.time)).map(x=>x.daily))-start.daily+end.daily); return Math.max(0,amount); }).filter(x=>x!==null);
        const todayKey = new Date().toLocaleDateString('en-CA', { timeZone:'Asia/Kolkata' });
        // Spell count and duration deliberately use one-minute cron samples,
        // never the ten-minute weather-history archive points.
        const spellRows = (await pool.query(`
            SELECT sample_time, daily_rain_mm, rain_rate_mmh
            FROM rain_spell_samples
            WHERE station_id = $1
              AND (sample_time AT TIME ZONE 'Asia/Kolkata')::date = $2::date
            ORDER BY sample_time ASC
        `, [s.id, todayKey])).rows.map(r => ({
            time: new Date(r.sample_time),
            daily: Number(r.daily_rain_mm),
            rate: Math.max(0, Number(r.rain_rate_mmh) || 0)
        }));
        const spellStats = calculateRainSpellStats(spellRows);
        const rainyDaysResult = await pool.query(`
            SELECT COUNT(*)::int AS rainy_days
            FROM imd_rain_daily
            WHERE station_id = $1
              AND window_date >= date_trunc('month', NOW() AT TIME ZONE 'Asia/Kolkata')::date
              AND window_date < (date_trunc('month', NOW() AT TIME ZONE 'Asia/Kolkata') + INTERVAL '1 month')::date
              AND total_mm >= 2.5
        `, [s.id]);
        const spell = value => value ? {
            totalMm: value.totalMm,
            durationMinutes: value.durationMinutes,
            peakRate: value.peakRate,
            startedAt: new Date(value.startedAt).toISOString()
        } : null;
        res.json({
            lastHour: rolling.length ? Number(rolling.at(-1).toFixed(1)) : null,
            peakHour: rolling.length ? Number(Math.max(...rolling).toFixed(1)) : null,
            rainyDaysThisMonth: Number(rainyDaysResult.rows[0]?.rainy_days || 0),
            spellsToday: spellStats.spellCount,
            currentSpell: spell(spellStats.currentSpell),
            longestSpell: spell(spellStats.longestSpell),
            series: rows.slice(-48).map(r=>({time:r.time.toISOString(),rate:Number(r.rate.toFixed(1)),rain:Number(r.daily.toFixed(1))}))
        });
    } catch(e) { res.status(503).json({error:e.message}); }
});

// Additive compact-data view. It reuses the existing per-station sync/cache path
// and deliberately exposes only the four values needed by Station Summary.
app.get("/api/station-summary", async (req, res) => {
    const stationIds = ['kknagar', 'neelangarai', 'ayyapakkam', 'sanatorium', 'annanagar', 'chromepet'];
    const stations = await Promise.all(stationIds.map(async (stationId) => {
        const station = STATIONS[stationId];
        try {
            const data = await syncWithEcowitt(station, false);
            if (!data) return { id: station.id, name: station.name, available: false };
            let imd = null;
            try {
                imd = await getImdLive(
                    station,
                    stationState[station.id].lastRawYearlyMm,
                    stationState[station.id].lastRawDailyMm,
                    Date.now()
                );
            } catch (imdError) {
                console.error(`Station Summary IMD unavailable [${station.id}]:`, imdError.message);
            }
            return {
                id: station.id,
                name: station.name,
                available: true,
                temperature: data.temp.current,
                rainfall24h: data.rain.total,
                rainfallImd: imd && imd.total !== null ? imd.total : null,
                rainRate: data.rain.rate,
                maxRainRate: data.rain.maxR,
                lastSync: data.lastSync
            };
        } catch (error) {
            console.error(`Station summary unavailable [${station.id}]:`, error.message);
            return { id: station.id, name: station.name, available: false };
        }
    }));
    res.json({ lastSync: new Date().toISOString(), stations });
});

app.get("/api/summary", async (req, res) => {
    const s = getStation(req);
    if (req.query.fresh === '1') {
        const st = stationState[s.id];
        st.summaryCache = null;
        st.lastSummaryFetchDate = null;
    }
    res.json(await getWeatherSummary(s));
});

app.get("/api/imd-history", async (req, res) => {
    const s = getStation(req);
    try {
        await ensureImdTables();
        const r = await pool.query(
            `SELECT to_char(window_date, 'YYYY-MM-DD') AS date, total_mm
             FROM imd_rain_daily WHERE station_id = $1
             ORDER BY window_date DESC LIMIT 30`, [s.id]);
        res.json(r.rows.map(x => ({ date: x.date, mm: Number(x.total_mm) })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Finalised IMD rainfall totals only.  Each row is dated by the ending
// 08:30 IST observation, matching the conventional IMD daily report.
app.get("/api/imd-summary", async (req, res) => {
    const s = getStation(req);
    const year = Number(req.query.year);
    const month = Number(req.query.month);
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
        return res.status(400).json({ error: 'A valid year and month are required.' });
    }
    try {
        await ensureImdTables();
        const r = await pool.query(
            `SELECT to_char(window_date, 'YYYY-MM-DD') AS record_date, total_mm
             FROM imd_rain_daily
             WHERE station_id = $1
               AND EXTRACT(YEAR FROM window_date) = $2
               AND EXTRACT(MONTH FROM window_date) = $3
             ORDER BY window_date DESC`,
            [s.id, year, month]
        );
        res.json(r.rows.map(row => ({
            record_date: row.record_date,
            total_rain_mm: Number(row.total_mm)
        })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get("/api/sync", async (req, res) => {
    const s = getStation(req);
    if (req.query.buffer === 'true') return res.json(await bufferOnlyUpdate(s));
    res.json(await syncWithEcowitt(s, req.query.write === 'true'));
});

app.get("/api/sync-all", async (req, res) => {
    const results = {};
    try {
        for (const stationId of ['kknagar', 'neelangarai', 'ayyapakkam', 'sanatorium', 'annanagar', 'chromepet']) {
            const s = STATIONS[stationId];
            if (req.query.buffer === 'true') {
                results[stationId] = await bufferOnlyUpdate(s);
            } else if (req.query.write === 'true') {
                results[stationId] = await syncWithEcowitt(s, true);
            }
        }
        res.json({ status: 'ok', timestamp: new Date().toISOString(), results });
    } catch (err) {
        console.error('Sync-all error:', err);
        res.status(500).json({ error: err.message });
    }
});


app.get("/api/history_graphs", async (req, res) => {
    const s = getStation(req);
    const todayISTStr = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" })).toLocaleDateString('en-CA');
    try {
        const historyRes = await pool.query(`
            SELECT * FROM weather_history
            WHERE station_id = $1
              AND (time AT TIME ZONE 'Asia/Kolkata')::date = $2::date
            ORDER BY time ASC
        `, [s.id, todayISTStr]);
        const history = historyRes.rows.map(r => ({
            time: r.time,
            temp: parseFloat(((r.temp_f - 32) * 5/9).toFixed(1)),
            hum:  r.humidity,
            wind: parseFloat((r.wind_speed_mph * 1.60934).toFixed(1)),
            rain: parseFloat((r.daily_rain_in * 25.4).toFixed(1))
        }));
        res.json(history);
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// NEW: Route to handle Historical Rainfall Fetch
app.get('/api/historical-rain', async (req, res) => {
    const { year } = req.query;
    if (!year) return res.status(400).json({ error: "Year is required" });
    // Historical rainfall is currently a KK Nagar-only archive. Do not return
    // KK Nagar records when another station is selected or requested directly.
    if ((req.query.station || 'kknagar').toLowerCase() !== 'kknagar') {
        return res.status(404).json({ error: 'Historical rainfall is available for KK Nagar only.' });
    }

    try {
        const result = await pool.query(
            'SELECT month_val, rainfall_mm FROM historical_rainfall WHERE year_val = $1 ORDER BY id ASC',
            [parseInt(year)]
        );
        res.json({ year: year, data: result.rows });
    } catch (err) {
        console.error("Historical DB Error:", err);
        res.status(500).json({ error: "Database query failed" });
    }
});

app.get('/manifest.json', (req, res) => {
    res.json({
        name: "KK Nagar Weather Hub",
        short_name: "Weather Hub",
        start_url: "/",
        display: "standalone",
        background_color: "#090d16",
        theme_color: "#38bdf8",
        icons: [
            {
                src: "/icon-192.png",
                sizes: "192x192",
                type: "image/png"
            },
            {
                src: "/icon-512.png",
                sizes: "512x512",
                type: "image/png"
            }
        ]
    });
});



app.get('/sw.js', (req, res) => {
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.type('application/javascript').send(`
const CACHE_NAME = 'kk-nagar-weather-v5';

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(['/', '/manifest.json']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

/* Always load the newest version when online.
   Use the cached page only when the device is offline. */
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.pathname.startsWith('/api/') || url.pathname === '/weather') return;

  event.respondWith(
    fetch(event.request)
      .catch(() => caches.match(event.request))
      .catch(() => caches.match('/'))
  );
});
    `);
});

// Icon routes - Use SVG directly (no sharp conversion needed)
app.get('/icon-192.png', (req, res) => {
    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192">
    <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" style="stop-color:#38bdf8;stop-opacity:1" />
            <stop offset="100%" style="stop-color:#0284c7;stop-opacity:1" />
        </linearGradient>
    </defs>
    <rect width="192" height="192" fill="url(#grad)"/>
    <text x="96" y="120" font-size="80" font-weight="bold" text-anchor="middle" fill="white" font-family="Arial">W</text>
</svg>`;
    res.type('image/svg+xml').send(svg);
});

app.get('/icon-512.png', (req, res) => {
    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
    <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" style="stop-color:#38bdf8;stop-opacity:1" />
            <stop offset="100%" style="stop-color:#0284c7;stop-opacity:1" />
        </linearGradient>
    </defs>
    <rect width="512" height="512" fill="url(#grad)"/>
    <text x="256" y="340" font-size="220" font-weight="bold" text-anchor="middle" fill="white" font-family="Arial">W</text>
</svg>`;
    res.type('image/svg+xml').send(svg);
});

// Screenshot routes
app.get('/screenshot-540.png', (req, res) => {
    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 720">
    <rect width="540" height="720" fill="#090d16"/>
    <text x="270" y="360" font-size="40" text-anchor="middle" fill="#38bdf8" font-weight="bold">KK Nagar Weather</text>
</svg>`;
    res.type('image/svg+xml').send(svg);
});

app.get('/screenshot-1280.png', (req, res) => {
    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
    <rect width="1280" height="720" fill="#090d16"/>
    <text x="640" y="360" font-size="60" text-anchor="middle" fill="#38bdf8" font-weight="bold">KK Nagar Weather Hub</text>
</svg>`;
    res.type('image/svg+xml').send(svg);
});


// 5. The User Interface (Your HTML)
const renderWeatherApp = () => `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta name="apple-mobile-web-app-title" content="KK Nagar Weather">
    <meta name="theme-color" content="#090d16">
    <link rel="icon" type="image/png" href="/icon-192.png">
    <link rel="apple-touch-icon" href="/icon-180.png">
    <link rel="manifest" href="/manifest.json">

    <script>
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
    .then(registration => registration.update())
    .catch(err => console.log('SW registration failed:', err));

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!window.swReloaded) {
      window.swReloaded = true;
      window.location.reload();
    }
  });
}
</script>


    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, shrink-to-fit=no, viewport-fit=cover">
    <script>
        // Chrome on iOS uses WebKit, so CSS feature detection cannot tell it
        // apart from Safari. Mark only Android browsers and iOS Chrome; the
        // compact rules below remain excluded from Safari and all desktops.
        if (/Android|CriOS/.test(navigator.userAgent)) {
            document.documentElement.classList.add('compact-mobile-client');
        }
    </script>
    <title>KK Nagar Weather Station</title>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&family=Red+Hat+Mono:wght@500;600&family=Outfit:wght@400;600;700&family=Sora:wght@400;500;600&display=swap" rel="stylesheet">
    <style>
    /* ☁️ E-INK LIGHT MODE (Anti-Glare / Matte)    */
    /* ========================================== */
    :root { 
        --bg: #e2e8f0 !important;        /* Slate 200: A true matte gray canvas, kills backlight glare */
        --card: #f8fafc;                 /* Slate 50: An off-white card face, removes the "flashlight" effect */
        --border: #cbd5e1;               /* Slate 300: Slightly deeper border to firmly ground the cards */
        --text: #1e293b !important;      /* Deep, muted charcoal (softer than before) */
        --muted: #64748b;                /* Mid-gray for secondary text */
        
        /* Muting the accents to stop them from looking "neon" */
        --accent: #0369a1;               /* A deeper, calmer ocean blue instead of bright royal blue */
        --lbl-color: #475569;            /* Soft slate for headings */
        --glow: 0 4px 15px -3px rgba(15, 23, 42, 0.08); /* Deeper, softer shadow to anchor the UI */
        --line: #e2e8f0;                 /* Inner dividers match the background */
    }
    /* ========================================== */
    /* 🌙 PREMIUM DARK MODE (OLED Obsidian)       */
    /* ========================================== */
    body.is-night {
        --bg: #090d16 !important;        /* Deep space midnight backing (not flat pitch black) */
        --card: #111827;                 /* Premium dark obsidian card blocks */
        --border: #1f2937;               /* Sleek metallic perimeter border */
        --text: #f8fafc !important;      /* Soft off-white cloud text to prevent neon glowing/bleeding */
        --muted: #94a3b8;                /* Soft metallic gray for secondary metrics */
        --accent: #38bdf8;               /* Radiant sky blue accents for premium highlight tracking */
        --lbl-color: #60a5fa;            /* Perfectly balanced luminous light blue for high title visibility */
        --glow: 0 20px 40px -15px rgba(0, 0, 0, 0.5); /* Heavy deep canvas room shadow */
        --line: #1f2937;                 /* Laser-etched internal dividers */
    }

     
    body { 
    margin: 0; 
    font-family: 'Outfit', sans-serif; 
    background: var(--bg); 
    color: var(--text); 
    /* 👇 FIX: Tight side margins on mobile so elements stretch across the screen nicely */
    padding: 16px 10px 120px 10px; 
    transition: background 0.4s ease, color 0.4s ease; 
    min-height: 100vh; 
    overflow-x: hidden; 
    box-sizing: border-box;
    padding-top: calc(16px + env(safe-area-inset-top, 0px));
    padding-left: calc(10px + env(safe-area-inset-left, 0px));
    padding-right: calc(10px + env(safe-area-inset-right, 0px));
}

/* 👇 RESTORES ORIGINAL SPACING ON DESKTOP SCREENS */
@media screen and (min-width: 768px) {
    body { 
        padding: 24px 24px 120px 24px; 
    }
}

    *, *:before, *:after { box-sizing: inherit; }

    .container { width: 100%; max-width: 1340px; margin: 0 auto; }
    
    /* 🎯 #1: ENHANCED HEADER WITH GRADIENT */
    .header { margin-bottom: 28px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; }
    
    .header h1 { 
        font-size: 28px; 
        font-weight: 900; 
        margin: 0; 
        letter-spacing: -1px;
        
        /* 🎨 NEW: Premium gradient text effect */
        background: linear-gradient(135deg, var(--text) 0%, var(--text) 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
        transition: all 0.4s ease;
    }

    body.is-night .header h1 {
        text-shadow: 0 2px 12px rgba(56, 189, 248, 0.15);
    }
    
    .header-actions { display: flex; align-items: center; gap: 12px; }
    
    .theme-toggle { background: var(--card); border: 1px solid var(--border); padding: 4px; border-radius: 14px; display: flex; gap: 4px; box-shadow: var(--glow); cursor: pointer; backdrop-filter: blur(20px); }
    .theme-btn { padding: 5px 12px; border-radius: 10px; font-size: 11px; font-weight: 700; transition: 0.2s ease; color: var(--muted); }
    .theme-btn.active { background: var(--accent); color: white; }

    /* 🎯 #2: PREMIUM STATUS BAR WITH GLOW */
    .status-bar { 
        display: flex; 
        align-items: center; 
        gap: 8px; 
        background: var(--card); 
        padding: 8px 16px; 
        border-radius: 100px; 
        
        /* 🎨 ENHANCED: Multi-layer shadow + glow */
        border: 1.5px solid var(--border);
        box-shadow: 
            0 4px 12px -2px rgba(3, 105, 161, 0.1),
            inset 0 1px 0 rgba(255, 255, 255, 0.5);
        backdrop-filter: blur(20px);
        -webkit-backdrop-filter: blur(20px);
        
        font-size: 12px; 
        font-weight: 600; 
        letter-spacing: 0.3px;
        transition: all 0.3s ease;
    }

    body.is-night .status-bar {
        box-shadow: 
            0 4px 16px -2px rgba(0, 0, 0, 0.4),
            inset 0 1px 0 rgba(56, 189, 248, 0.1);
    }

    /* Hover lift effect */
    @media (hover: hover) {
        .status-bar:hover {
            transform: translateY(-2px);
            box-shadow: 
                0 8px 20px -4px rgba(3, 105, 161, 0.15),
                inset 0 1px 0 rgba(255, 255, 255, 0.6);
        }

        body.is-night .status-bar:hover {
            box-shadow: 
                0 8px 24px -4px rgba(56, 189, 248, 0.2),
                inset 0 1px 0 rgba(56, 189, 248, 0.15);
        }
    }
    
    .live-dot { width: 6px; height: 6px; background: #10b981; border-radius: 50%; animation: blink 2s infinite; box-shadow: 0 0 8px #10b981; }
    @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
    

    .grid-system { 
        display: grid; 
        grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); 
        gap: 16px; 
        margin-bottom: 32px; 
        width: 100%;
    }
    
    @media screen and (min-width: 768px) {
        .grid-system { 
            /* !important forces the browser to kill any 4-column ghost styles */
            grid-template-columns: repeat(2, 1fr) !important; 
        }
    }
    @media (min-width: 1100px) {
        .grid-system { grid-template-columns: repeat(4, 1fr); }
    }

    /* 🎯 #3: COLORED TOP BORDERS ON CARDS */
    .card { 
        background: var(--card); 
        padding: 20px; 
        border-radius: 24px; 
        
        /* 🎨 ENHANCED: Colored top accent border */
        border: 1px solid var(--border); 
        border-top: 3px solid var(--accent);
        border-top-left-radius: 24px;
        border-top-right-radius: 24px;
        
        backdrop-filter: blur(30px); 
        -webkit-backdrop-filter: blur(30px); 
        box-shadow: var(--glow); 
        position: relative; 
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 24px;
        width: 100%;
        transition: all 0.35s cubic-bezier(0.22, 1, 0.36, 1);
    }

    /* Individual card color themes */
    .grid-system .card:nth-child(1) { 
        border-top-color: #ef4444; /* Temperature = Warm Red */
    }

    .grid-system .card:nth-child(2) { 
        border-top-color: #f97316; /* Wind = Orange */
    }

    .grid-system .card:nth-child(3) { 
        border-top-color: #3b82f6; /* Rain = Blue */
    }

    .grid-system .card:nth-child(4) { 
        border-top-color: #06b6d4; /* Atmospheric = Cyan */
    }
    
    #windCanvas { position: absolute; top: 0; left: 0; width: 100%; height: 100%; z-index: 0; pointer-events: none; border-radius: 24px; }
    .card > *:not(canvas) { position: relative; z-index: 5; }

    /* 🏷️ FIXED LABEL EYE STRAIN: Uses dedicated heading variables with tracked spacing */
    .label { 
        color: var(--lbl-color); 
        font-size: 11px; 
        font-weight: 800; 
        text-transform: uppercase; 
        letter-spacing: 1.5px; 
        margin-bottom: 14px; 
        transition: color 0.3s ease;
    }
    
    /* 🎯 #4 & #5: SMOOTH TRANSITIONS + MAIN VALUES WITH PREMIUM DEPTH */
    .main-val { 
        font-size: 52px; 
        font-weight: 800; 
        margin: 0; 
        
        /* 🎨 ENHANCED: Better letter spacing + depth */
        letter-spacing: -2px; 
        display: flex; 
        align-items: baseline; 
        line-height: 1; 
        font-variant-numeric: tabular-nums;
        
        /* Subtle text shadow for depth */
        text-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
        transition: all 0.4s ease;
    }

    body.is-night .main-val {
        text-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
    }
    
    .unit { font-size: 18px; font-weight: 600; color: var(--muted); margin-left: 3px; }

    /* All numeric values animate smoothly */
    .main-val span,
    .cell-val,
    .pod-val,
    .limit-row-pod,
    #t, #w, #r_tot, #pr,
    #mx, #mn, #mw, #mg,
    #r_rate, #mr, #rf, #h_val, #d_val,
    #r_month, #r_swm, #r_year,
    #sol, #uv {
        /* 🎨 SMOOTH: Transition animation on value changes */
        transition: all 0.35s cubic-bezier(0.22, 1, 0.36, 1);
        font-variant-numeric: tabular-nums; /* Prevents width jumping */
    }

    /* Special smooth transition for trend indicators */
    #tTrendBox {
        transition: all 0.4s cubic-bezier(0.22, 1, 0.36, 1);
    }

    /* EQUAL COMPACT GRID PANELS */
    .row-block { 
    display: grid; 
    /* This locks the layout mathematically: 52% left, 1px line, remaining space right. ZERO wobble. */
    grid-template-columns: 52% 1px 1fr; 
    align-items: center; 
    width: 100%; 
}

.left-panel { 
    display: flex; 
    flex-direction: column; 
    justify-content: center; 
    align-items: flex-start; 
    padding-right: 16px; /* Keeps text away from the line */
    box-sizing: border-box;
    min-width: 0; /* Prevents wide numbers from breaking the grid */
}

.right-panel { 
    display: flex; 
    flex-direction: column; 
    gap: 12px; 
    justify-content: center; 
    padding-left: 16px; /* Keeps text away from the line */
    align-items: flex-start; 
    box-sizing: border-box;
    min-width: 0;
}
    
   .v-line { 
    width: 1px; 
    height: 75px; 
    /* Silky smooth fade out at the top and bottom */
    background: linear-gradient(to bottom, transparent 0%, var(--line) 15%, var(--line) 85%, transparent 100%); 
    opacity: 0.5; /* Makes it look sleek and expensive */
    justify-self: center; /* Centers it perfectly in its 1px grid track */
}

    /* HIGH PROMINENCE COMPACT VALUE PODS (PROMINENCE BUMPED BY +0.5) */
    .limit-row-pod { display: flex; align-items: center; justify-content: flex-start; gap: 6px; width: 100%; font-size: 15px; font-weight: 700; line-height: 1; }
    .pod-lbl { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px; opacity: 0.9; }
    .pod-val { font-variant-numeric: tabular-nums; }

    .mod-divider { 
    display: none;
}

    .modular-inline-stack { 
        display: grid; 
        grid-template-columns: repeat(3, 1fr); 
        gap: 4px; 
        width: 100%; 
        background: transparent !important;
        border: none !important;
        padding: 4px 0 0 0;
    }
    .stack-2-col { grid-template-columns: repeat(2, 1fr); }

    /* 🎯 BONUS: ENHANCED MODULAR CELLS */
    .modular-cell {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        padding: 16px 8px;
        transition: all 0.3s cubic-bezier(0.22, 1, 0.36, 1);
        position: relative;
    }

    /* 🎨 LASER LIGHT DIVIDERS - NO BACKGROUND */
    .modular-cell {
        border-right: 1px solid transparent;
        background: transparent !important;
        box-shadow: none !important;
        position: relative;
    }

    /* Light mode: Subtle laser divider */
    .modular-cell::after {
        content: '';
        position: absolute;
        right: 0;
        top: 10%;
        bottom: 10%;
        width: 1px;
        background: linear-gradient(to bottom,
            transparent 0%,
            rgba(3, 105, 161, 0.3) 15%,
            rgba(3, 105, 161, 0.5) 50%,
            rgba(3, 105, 161, 0.3) 85%,
            transparent 100%);
        box-shadow: 0 0 8px rgba(3, 105, 161, 0.2);
    }

    body.is-night .modular-cell::after {
        background: linear-gradient(to bottom,
            transparent 0%,
            rgba(56, 189, 248, 0.4) 15%,
            rgba(56, 189, 248, 0.6) 50%,
            rgba(56, 189, 248, 0.4) 85%,
            transparent 100%);
        box-shadow: 0 0 12px rgba(56, 189, 248, 0.3);
    }

    .modular-cell:last-child::after {
        display: none; /* No divider on last cell */
    }

    /* Hover effect - subtle glow on divider */
    @media (hover: hover) {
        .modular-cell:hover::after {
            box-shadow: 0 0 16px rgba(3, 105, 161, 0.4);
        }

        body.is-night .modular-cell:hover::after {
            box-shadow: 0 0 20px rgba(56, 189, 248, 0.5);
        }
    }
    
    .cell-lbl { font-size: 9px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--muted); font-weight: 700; margin-bottom: 4px; }
    .cell-val { font-size: 15px; font-weight: 700; color: var(--text); }

    .sub-pill { font-size: 11px; font-weight: 600; color: var(--text); display: inline-flex; align-items: center; gap: 4px; margin-top: 8px; }

    /* ADVANCED HIGH-PROMINENCE COMPASS HUD WITH HUD CARDINAL TEXTS */
    .compass-container { position: relative; width: 72px; height: 72px; margin: 0 auto; display: flex; align-items: center; justify-content: center; }
    .compass-ui { 
        width: 100%; height: 100%; 
        border: 1.5px solid var(--line); 
        border-radius: 50%; 
        position: absolute; top:0; left:0; 
        display: flex; align-items: center; justify-content: center;
        background: radial-gradient(circle, rgba(2,132,199,0.06) 0%, transparent 70%);
        box-shadow: inset 0 0 12px rgba(2,132,199,0.08);
    }
    
    .cardinal-pt { position: absolute; font-size: 9px; font-weight: 900; color: var(--muted); line-height: 1; }
    .pt-n { top: 2px; } .pt-s { bottom: 2px; } .pt-e { right: 4px; } .pt-w { left: 4px; }

    #needle { width: 3px; height: 46px; background: linear-gradient(to bottom, #ef4444 50%, var(--muted) 50%); clip-path: polygon(50% 0%, 100% 100%, 50% 85%, 0% 100%); transition: transform 2s cubic-bezier(0.1, 0.9, 0.2, 1); z-index: 2; }

    .time-mark { font-size: 9px; color: var(--muted); font-weight: 500; display: inline-block; margin-left: 4px; opacity: 0.75; }
    
    .nav-tabs { display: flex; gap: 8px; margin-bottom: 24px; }
    
    /* 🎯 BONUS: TAB BUTTON ENHANCEMENTS */
    .tab-btn {
        background: var(--card);
        border: 1px solid var(--border);
        padding: 12px 24px;
        border-radius: 14px;
        color: var(--text);
        font-weight: 700;
        cursor: pointer;
        transition: all 0.25s cubic-bezier(0.22, 1, 0.36, 1);
        backdrop-filter: blur(20px);
        font-size: 13px;
        letter-spacing: 0.2px;
    }

    .tab-btn.active {
        background: var(--accent);
        color: white;
        border-color: var(--accent);
        box-shadow: 
            0 4px 12px -2px rgba(3, 105, 161, 0.3),
            inset 0 1px 0 rgba(255, 255, 255, 0.2);
        transform: translateY(-2px);
    }

    body.is-night .tab-btn.active {
        box-shadow:
            0 4px 16px -2px rgba(56, 189, 248, 0.4),
            inset 0 1px 0 rgba(56, 189, 248, 0.3);
    }

    @media (hover: hover) {
        .tab-btn:hover:not(.active) {
            background: var(--card);
            border-color: var(--accent);
            box-shadow: 0 4px 8px -2px rgba(3, 105, 161, 0.1);
        }
    }

    .graphs-wrapper { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; margin-top: 20px; }
    .graph-card { background: var(--card); padding: 24px; border-radius: 24px; border: 1px solid var(--border); height: 320px; box-shadow: var(--glow); display: flex; flex-direction: column; overflow: hidden; }
    .graph-card canvas { flex-grow: 1; width: 100% !important; height: 100% !important; }

    .trend-up { color: #ef4444; font-weight: bold; } .trend-down { color: #0ea5e9; font-weight: bold; }

    .pro-summary-table { background: var(--card); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); border: 1px solid var(--border); border-radius: 24px; box-shadow: var(--glow); overflow: hidden; display: flex; flex-direction: column; width: 100%; }
    .pro-row { display: flex; justify-content: space-between; align-items: center; padding: 22px 24px; border-bottom: 1px solid var(--border); gap: 16px; width: 100%; box-sizing: border-box; }
    .pro-row:last-child { border-bottom: none; }
    .pro-label { font-size: 14px; font-weight: 700; color: var(--text); flex: 0 0 120px; min-width: 120px; }
    .pro-data-group { display: flex; align-items: center; gap: 24px; flex: 1; justify-content: flex-end; min-width: 0; }
    .pro-data-item { display: flex; flex-direction: column; align-items: flex-end; min-width: 95px; }
    .pro-sub { font-size: 9px; text-transform: uppercase; letter-spacing: 1px; color: var(--muted); font-weight: 700; margin-bottom: 4px; white-space: nowrap; }
    .pro-val { font-size: 20px; font-weight: 800; line-height: 1; white-space: nowrap; }
    .pro-divider { width: 1px; height: 24px; background: var(--border); opacity: 0.5; flex-shrink: 0; }
    
    .glass-select { background: var(--card) !important; border: 1px solid var(--border); border-radius: 12px; padding: 8px 12px; font-family: inherit; font-weight: 600; color: var(--text) !important; outline: none; cursor: pointer; appearance: none; -webkit-appearance: none; background-image: url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e"); background-repeat: no-repeat; background-position: right 10px center; background-size: 1em; padding-right: 40px; }

    @keyframes countUp {
        from { transform: translateY(8px); opacity: 0; }
        to { transform: translateY(0); opacity: 1; }
    }
    .num-flip {
        display: inline-block;
        animation: countUp 0.4s cubic-bezier(0.22, 1, 0.36, 1);
    }

    @media screen and (max-width: 767px) {
    body {
        background: var(--card) !important; 
        padding: calc(24px + env(safe-area-inset-top, 0px)) 16px 120px 16px;
    }

    .card {
        background: transparent !important; 
        border: none !important;            
        box-shadow: none !important;        
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
        padding: 20px 4px !important;       
        border-radius: 0 !important;
        position: relative; /* Setup anchor for the premium custom line */
        border-top: none; /* Remove colored top border on mobile */
    }

    /* 👇 THE AURORA SEPARATOR: Fades out completely at both ends */
    .card::after {
        content: '';
        position: absolute;
        bottom: 0;
        left: 0;
        width: 100%;
        height: 1px;
        background: linear-gradient(to right, 
            transparent 0%, 
            var(--border) 20%, 
            var(--accent) 50%, 
            var(--border) 80%, 
            transparent 100%
        );
        opacity: 0.4; /* Soft, non-intrusive elegance */
    }

    .card:last-of-type::after {
        display: none; /* Keeps the final block clean */
    }

    .pro-summary-table {
        border: none !important;
        box-shadow: none !important;
        background: transparent !important;
    }

    .status-bar {
        box-shadow: none;
        border: 1px solid var(--border);
    }
}

/* ======================================================= */
/* 💻 DESKTOP: 2x2 GRID WITH INDIVIDUAL CARD BORDERS      */
/* ======================================================= */
@media screen and (min-width: 768px) {
    /* Keep cards separate with proper spacing */
    .grid-system {
        display: grid;
        grid-template-columns: repeat(2, 1fr) !important;
        gap: 16px;
        margin-bottom: 32px;
        width: 100%;
    }

    /* Restore individual card styling */
    .grid-system .card {
        background: var(--card) !important;
        border: 1px solid var(--border) !important;
        border-top: 3px solid var(--accent) !important;
        border-radius: 24px !important;
        box-shadow: var(--glow) !important;
        backdrop-filter: blur(30px) !important;
        -webkit-backdrop-filter: blur(30px) !important;
        padding: 28px !important;
        position: relative;
        transition: all 0.35s cubic-bezier(0.22, 1, 0.36, 1);
    }

    /* Hover elevation effect */
    @media (hover: hover) {
        .grid-system .card:hover {
            transform: translateY(-4px);
            box-shadow: 
                0 20px 25px -5px rgba(0, 0, 0, 0.15),
                var(--glow) !important;
        }
    }

    /* Individual card color themes */
    .grid-system .card:nth-child(1) { border-top-color: #ef4444; } /* Temperature = Red */
    .grid-system .card:nth-child(2) { border-top-color: #f97316; } /* Wind = Orange */
    .grid-system .card:nth-child(3) { border-top-color: #3b82f6; } /* Rain = Blue */
    .grid-system .card:nth-child(4) { border-top-color: #06b6d4; } /* Atmospheric = Cyan */
}


.header { flex-wrap: wrap; }
.station-picker { position: relative; min-width: 0; flex: 1 1 auto; }

.header-actions { flex-shrink: 0; }

.title-trigger {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: transparent;
    border: none;
    padding: 4px 0;
    margin: 0;
    cursor: pointer;
    font-family: inherit;
    text-align: left;
    max-width: 100%;
}
.title-trigger h1 {
    font-size: 21px;
    font-weight: 900;
    letter-spacing: -0.4px;
    margin: 0;
    color: var(--text);
}
.pin-toggle {
    flex-shrink: 0;
    width: 24px;
    height: 24px;
    border-radius: 8px;
    background: rgba(56,189,248,0.12);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    transition: transform 0.2s ease, background 0.2s ease;
}
.title-trigger.open .pin-toggle {
    background: var(--accent);
    transform: scale(0.92);
}



.station-menu {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    min-width: 220px;
    max-width: min(280px, calc(100vw - 32px));
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 16px;
    box-shadow: 0 14px 32px -8px rgba(15,23,42,0.2), var(--glow);
    overflow: hidden;
    z-index: 100;
    opacity: 0;
    transform: translateY(-6px) scale(0.98);
    pointer-events: none;
    transition: all 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}
.station-menu.open { opacity: 1; transform: translateY(0) scale(1); pointer-events: auto; }

.menu-eyebrow {
    font-size: 10px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase;
    color: var(--muted); padding: 12px 14px 6px;
}

.station-menu-item {
    display: flex; align-items: center; gap: 10px;
    padding: 12px 14px; font-size: 14px; font-weight: 700; color: var(--text);
    cursor: pointer; border-top: 1px solid var(--border);
}
.station-menu-item .pin { font-size: 13px; opacity: 0.7; }
.station-menu-item .check {
    margin-left: auto; width: 16px; height: 16px; border-radius: 50%;
    background: var(--accent); color: #fff; font-size: 10px;
    display: none; align-items: center; justify-content: center;
}
.station-menu-item.active { color: var(--accent); background: rgba(3, 105, 161, 0.07); }
.station-menu-item.active .check { display: flex; }
.station-menu-item:active { background: rgba(3, 105, 161, 0.12); }

@media screen and (max-width: 400px) {
    .header h1 { font-size: 19px; }
}

/* ============================================================
   📱 ANDROID / CHROME FIX LAYER
   Target: Non-Safari mobile browsers (Android Chrome, Firefox
   for Android, Samsung Internet, etc.)
   Method: Safari sets -webkit-touch-callout on its elements;
   we detect its absence to safely scope every rule here.
   iOS Safari and ALL desktop browsers are untouched.
   ============================================================ */

/* Step 1 — Force correct text sizing on Android.
   Android Chrome can apply a "font boosting" algorithm on
   overflow containers. This kills it globally for our app. */
@supports not (-webkit-touch-callout: none) {
    * {
        text-size-adjust: none;
        -webkit-text-size-adjust: none;
    }
}

/* Step 2 — Mobile-only Android rules (max-width: 767px).
   All rules below are double-gated:
   (a) @supports not (-webkit-touch-callout: none)  → non-Safari
   (b) @media (max-width: 767px)                    → mobile only
   Desktop and iOS Safari are completely unaffected. */
@supports not (-webkit-touch-callout: none) {
    @media screen and (max-width: 767px) {

        /* Keep all three main tabs on one compact row on Android */
.container > .nav-tabs {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 5px;
    width: 100%;
    margin-bottom: 18px;
}

.container > .nav-tabs .tab-btn {
    width: 100%;
    min-width: 0;
    padding: 8px 2px;
    font-size: clamp(9px, 2.7vw, 11px);
    line-height: 1.15;
    letter-spacing: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

        .main-val {
    font-size: clamp(32px, 9vw, 40px);
    letter-spacing: -1px;
}

.unit {
    font-size: clamp(12px, 3.5vw, 15px);
}

#mx, #mn {
    font-size: clamp(15px, 4.8vw, 20px) !important;
}

#r_rate, #mr {
    font-size: clamp(16px, 5vw, 22px) !important;
}

        /* ── CARD INTERNAL LAYOUT: prevent overflow ── */
        .card {
            overflow: hidden;
        }
        .row-block {
            /* Shift left column to 48% so right panel has more room */
            grid-template-columns: 48% 1px 1fr;
            gap: 0;
        }
        .left-panel {
            padding-right: 10px;
            min-width: 0;
            overflow: hidden;
        }
        .right-panel {
            padding-left: 10px;
            min-width: 0;
            overflow: hidden;
        }

        /* ── 24H SUMMARY: compact horizontal rows on Android ── */
.pro-summary-table {
    width: 100%;
    overflow: hidden;
}

.pro-row {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr);
    align-items: center;
    padding: 12px 10px;
    gap: 8px;
}

.pro-label {
    font-size: 12px;
    min-width: 0;
    white-space: nowrap;
}

/* Smaller coloured dot beside Temp, Wind, and Rainfall */
.pro-label span[style] {
    margin-right: 4px !important;
    font-size: 13px !important;
}

.pro-data-group {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 1px minmax(0, 1fr);
    align-items: center;
    width: 100%;
    min-width: 0;
    gap: 7px;
}

.pro-data-item {
    align-items: flex-start;
    min-width: 0;
}

.pro-sub {
    font-size: 7px;
    letter-spacing: 0.4px;
    white-space: nowrap;
}

.pro-val {
    font-size: clamp(13px, 4.2vw, 17px);
    white-space: nowrap;
}

.pro-divider {
    width: 1px;
    height: 26px;
    margin: 0;
}

/* Rainfall has one value, so give it the full right section */
.pro-row:nth-child(3) .pro-data-group {
    grid-template-columns: 1fr;
}

.pro-row:nth-child(3) .pro-divider,
.pro-row:nth-child(3) .pro-data-item[style*="visibility"] {
    display: none !important;
}

        /* ── MODULAR CELLS (Feels Like / Humidity / Dew) ── */
        .cell-val {
            font-size: clamp(12px, 4vw, 15px);
        }
        .cell-lbl {
            font-size: 8px;
        }

        /* ── GRAPH CARDS ── */
        .graph-card {
            height: 260px;
            padding: 16px;
        }

        /* ── HISTORICAL DATA CARDS ── */
        /* Seasonal summary row: 3-col grid with smaller text */
        .archive-container [style*="grid-template-columns: repeat(3, 1fr)"] > div {
            padding: 12px 4px !important;
        }
        .archive-container [style*="font-size: 1.7rem"] {
            font-size: clamp(1.1rem, 4.5vw, 1.7rem) !important;
        }
        .archive-container [style*="font-size: 3rem"] {
            font-size: clamp(2rem, 8vw, 3rem) !important;
        }
        .archive-container [style*="font-size: 1.4rem"] {
            font-size: clamp(1rem, 3.5vw, 1.4rem) !important;
        }

        /* ── HEADER: keep station title + controls on one row ── */
        .header {
            gap: 10px;
            margin-bottom: 18px;
        }
        .title-trigger h1 {
            font-size: clamp(16px, 5vw, 21px);
        }
        .header-actions {
            gap: 8px;
        }
        .theme-toggle {
            padding: 3px;
        }
        .theme-btn {
            padding: 4px 8px;
            font-size: 10px;
        }
        .status-bar {
            font-size: 11px;
            padding: 6px 12px;
        }

        /* ── GLASS SELECT (year/month pickers) ── */
        .glass-select {
            font-size: 13px;
            padding: 6px 32px 6px 10px;
        }
    }
}

/* Chrome on iOS reports Safari's WebKit capabilities, so it does not enter
   the feature-query block above.  This class is set only for Android or
   CriOS, and the width gate excludes tablets/desktops. Safari is untouched. */
@media screen and (max-width: 767px) {
    html.compact-mobile-client,
    html.compact-mobile-client * {
        text-size-adjust: 100%;
        -webkit-text-size-adjust: 100%;
    }

    html.compact-mobile-client body {
        padding: calc(16px + env(safe-area-inset-top, 0px)) 10px 100px;
    }

    html.compact-mobile-client .header {
        gap: 10px;
        margin-bottom: 18px;
    }

    html.compact-mobile-client .title-trigger h1 {
        font-size: clamp(16px, 5vw, 21px);
    }

    html.compact-mobile-client .header-actions { gap: 8px; }
    html.compact-mobile-client .theme-toggle { padding: 3px; }
    html.compact-mobile-client .theme-btn { padding: 4px 8px; font-size: 10px; }
    html.compact-mobile-client .status-bar { padding: 6px 12px; font-size: 11px; }

    html.compact-mobile-client .container > .nav-tabs {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 5px;
        width: 100%;
        margin-bottom: 18px;
    }

    html.compact-mobile-client .container > .nav-tabs .tab-btn {
        width: 100%;
        min-width: 0;
        padding: 8px 2px;
        font-size: clamp(9px, 2.7vw, 11px);
        line-height: 1.15;
        letter-spacing: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    html.compact-mobile-client .main-val { font-size: clamp(32px, 9vw, 40px); letter-spacing: -1px; }
    html.compact-mobile-client .unit { font-size: clamp(12px, 3.5vw, 15px); }
    html.compact-mobile-client #mx,
    html.compact-mobile-client #mn { font-size: clamp(15px, 4.8vw, 20px) !important; }
    html.compact-mobile-client #r_rate,
    html.compact-mobile-client #mr { font-size: clamp(16px, 5vw, 22px) !important; }

    html.compact-mobile-client .card { overflow: hidden; }
    html.compact-mobile-client .row-block { grid-template-columns: 48% 1px 1fr; gap: 0; }
    html.compact-mobile-client .left-panel { padding-right: 10px; min-width: 0; overflow: hidden; }
    html.compact-mobile-client .right-panel { padding-left: 10px; min-width: 0; overflow: hidden; }
}

#pwa-install-banner[hidden] {
    display: none;
}

#pwa-install-banner {
    position: fixed;
    left: 16px;
    right: 16px;
    bottom: 16px;
    z-index: 9999;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px 16px;
    border: 1px solid rgba(56, 189, 248, 0.55);
    border-radius: 16px;
    background: #111827;
    color: #f8fafc;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
}

#pwa-install-text {
    flex: 1;
    font-size: 13px;
    line-height: 1.35;
}

#pwa-install-button {
    border: 0;
    border-radius: 10px;
    padding: 9px 13px;
    background: #38bdf8;
    color: #082f49;
    font-weight: 800;
    cursor: pointer;
}

#pwa-install-close {
    border: 0;
    background: transparent;
    color: #94a3b8;
    font-size: 22px;
    cursor: pointer;
}

/* Additive application navigation — isolated from the existing dashboard UI. */
.dashboard-nav-host { flex: 0 0 auto; display: flex; align-items: center; }
.dashboard-nav-toggle {
    width: 42px; height: 42px; padding: 0; border: 1px solid var(--border);
    border-radius: 13px; background: var(--card); color: var(--text); cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; box-shadow: var(--glow);
    -webkit-tap-highlight-color: transparent;
}
.dashboard-nav-toggle svg { width: 20px; height: 20px; stroke: currentColor; }
.dashboard-nav-toggle:focus-visible, .dashboard-nav-link:focus-visible { outline: 3px solid rgba(56, 189, 248, 0.5); outline-offset: 3px; }
.dashboard-nav-overlay {
    position: fixed; inset: 0; z-index: 10000; background: rgba(2, 6, 23, 0.42);
    opacity: 0; pointer-events: none; transition: opacity 0.2s ease;
}
.dashboard-nav-overlay.is-open { opacity: 1; pointer-events: auto; }
.dashboard-nav-drawer {
    position: fixed; z-index: 10001; top: 0; bottom: 0; left: 0; width: min(310px, calc(100vw - 46px));
    padding: calc(22px + env(safe-area-inset-top, 0px)) 16px 24px calc(16px + env(safe-area-inset-left, 0px));
    background: var(--card); border-right: 1px solid var(--border); box-shadow: 18px 0 42px rgba(2, 6, 23, 0.25);
    transform: translateX(-105%); transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
    display: flex; flex-direction: column; gap: 18px;
}
.dashboard-nav-drawer.is-open { transform: translateX(0); }
.dashboard-nav-heading { color: var(--muted); font-size: 11px; font-weight: 800; letter-spacing: 1.4px; text-transform: uppercase; }
.dashboard-nav-links { display: grid; gap: 8px; }
.dashboard-nav-link {
    min-height: 48px; width: 100%; border: 1px solid transparent; border-radius: 13px; background: transparent;
    color: var(--text); cursor: pointer; font: 700 15px/1 'Outfit', sans-serif; text-align: left; padding: 0 14px;
}
.dashboard-nav-link.active { color: white; background: var(--accent); border-color: var(--accent); }
.dashboard-nav-link:active { transform: scale(0.98); }
body.dashboard-nav-open { overflow: hidden; }
.station-summary-page-title { display: none; align-items: center; flex-wrap: wrap; gap: 12px; min-width: 0; color: var(--text); font-size: 28px; font-weight: 900; letter-spacing: -0.8px; }
.station-summary-mode-switch { display: inline-flex; align-items: center; gap: 3px; padding: 3px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); box-shadow: 0 7px 18px -14px rgba(56, 189, 248, .8); }
.station-summary-mode-button { min-height: 28px; padding: 0 10px; border: 0; border-radius: 999px; background: transparent; color: var(--muted); cursor: pointer; font: inherit; font-size: 10px; font-weight: 700; letter-spacing: .04em; }
.station-summary-mode-button.is-active { color: white; background: var(--accent); box-shadow: 0 5px 12px -8px rgba(56, 189, 248, .95); }
.station-summary-mode-mobile-toggle { display: none; place-items: center; width: 32px; height: 32px; padding: 0; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--accent); cursor: pointer; font-size: 17px; font-weight: 700; line-height: 1; box-shadow: 0 7px 18px -14px rgba(56, 189, 248, .8); }
body.station-summary-active .station-picker,
body.station-summary-active .header-actions,
body.station-summary-active .nav-tabs { display: none; }
body.station-summary-active .station-summary-page-title { display: flex; }
body.station-summary-active .header { justify-content: flex-start; margin-bottom: 28px; }
@media screen and (max-width: 767px) {
    .station-summary-page-title { gap: 8px; }
    .station-summary-mode-switch { display: none; }
    .station-summary-mode-mobile-toggle { display: inline-grid; }
}

/* Additive Station Summary page — all selectors are intentionally namespaced. */
.station-summary-shell { width: 100%; }
.station-summary-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; width: 100%; }
.station-summary-card {
    min-width: 0; padding: 16px; border: 1px solid var(--border); border-radius: 18px;
    background: var(--card); box-shadow: var(--glow); position: relative; overflow: hidden;
}
.station-summary-card-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.station-summary-name { overflow: hidden; color: var(--accent); font-size: 15px; font-weight: 900; letter-spacing: -0.2px; text-overflow: ellipsis; white-space: nowrap; }
.station-summary-name::before { content: ''; display: inline-block; width: 8px; height: 8px; margin: 0 8px 1px 0; border-radius: 50%; background: currentColor; box-shadow: 0 0 0 4px rgba(56, 189, 248, 0.12); }
.station-summary-live { display: inline-flex; align-items: center; flex: 0 0 auto; gap: 5px; color: var(--muted); font-size: 9px; font-weight: 800; letter-spacing: 0.7px; }
.station-summary-live::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: #34d399; box-shadow: 0 0 8px rgba(52, 211, 153, 0.7); }
.station-summary-metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 8px; margin-top: 15px; }
.station-summary-metric { min-width: 0; position: relative; }
.station-summary-label { display: block; overflow: hidden; color: var(--muted); font-size: 9px; font-weight: 800; letter-spacing: 0.45px; text-overflow: ellipsis; text-transform: uppercase; white-space: nowrap; }
.station-summary-value { display: block; overflow: hidden; margin-top: 4px; color: var(--text); font-size: clamp(15px, 2.1vw, 21px); font-weight: 800; font-variant-numeric: tabular-nums; letter-spacing: -0.6px; text-overflow: ellipsis; white-space: nowrap; }
.station-summary-metric:nth-child(odd)::after { content: ''; position: absolute; top: 2px; right: -5px; bottom: 2px; width: 1px; background: linear-gradient(to bottom, transparent, var(--border) 18%, var(--border) 82%, transparent); }
.station-summary-metric:nth-child(-n+2)::before { content: ''; position: absolute; right: 0; bottom: -7px; left: 0; height: 1px; background: linear-gradient(to right, transparent, var(--border) 14%, var(--border) 86%, transparent); }
.station-summary-card:nth-child(1) .station-summary-name { color: #fb7185; }
.station-summary-card:nth-child(2) .station-summary-name { color: #fbbf24; }
.station-summary-card:nth-child(3) .station-summary-name { color: #22d3ee; }
.station-summary-card:nth-child(4) .station-summary-name { color: #a78bfa; }
.station-summary-metric:nth-child(2) .station-summary-value { color: #38bdf8; }
.station-summary-metric:nth-child(3) .station-summary-value { color: #2dd4bf; }
.station-summary-metric:nth-child(4) .station-summary-value { color: #f472b6; }
.station-summary-unavailable { margin: 15px 0 1px; color: var(--muted); font-size: 12px; font-weight: 700; }
@media screen and (max-width: 430px) {
    .dashboard-nav-toggle { width: 40px; height: 40px; }
    .station-summary-grid { gap: 8px; }
    .station-summary-card { padding: 12px 10px; border-radius: 15px; }
    .station-summary-name { font-size: 13px; }
    .station-summary-metrics { gap: 10px 5px; margin-top: 12px; }
    .station-summary-label { font-size: 8px; letter-spacing: 0.2px; }
    .station-summary-value { font-size: 14px; }
}

/* Dedicated Station Summary sizing: large 2×2 desktop cards and readable mobile scrolling. */
@media screen and (min-width: 768px) {
    .station-summary-grid {
        min-height: min(720px, calc(100vh - 150px));
        grid-template-rows: repeat(2, minmax(270px, 1fr));
        gap: 18px;
    }
    .station-summary-card { padding: 28px; border-radius: 22px; }
    .station-summary-name { font-size: 21px; }
    .station-summary-metrics { gap: 26px 18px; margin-top: 32px; }
    .station-summary-label { font-size: 11px; letter-spacing: 0.7px; }
    .station-summary-value { margin-top: 7px; font-size: clamp(23px, 2vw, 31px); }
}

@media screen and (max-width: 767px) {
    .station-summary-page-title { gap: 8px; font-size: clamp(22px, 7vw, 28px); }
    .station-summary-mode-switch { padding: 2px; }
    .station-summary-mode-button { min-height: 26px; padding: 0 8px; font-size: 9px; }
    .station-summary-grid { grid-template-columns: minmax(0, 1fr); gap: 12px; }
    .station-summary-card { min-height: 184px; padding: 20px; border-radius: 18px; }
    .station-summary-name { font-size: 20px; }
    .station-summary-metrics { gap: 20px 12px; margin-top: 20px; }
    .station-summary-label { font-size: 10px; letter-spacing: 0.45px; }
    .station-summary-value { margin-top: 6px; font-size: 23px; }
}

/* Station Summary polish: restrained data hierarchy and a compact navigation sheet. */
.dashboard-nav-drawer {
    top: 12px;
    bottom: 12px;
    width: min(264px, 68vw);
    padding: calc(18px + env(safe-area-inset-top, 0px)) 14px 18px calc(14px + env(safe-area-inset-left, 0px));
    border: 1px solid var(--border);
    border-left: 0;
    border-radius: 0 20px 20px 0;
    box-shadow: 14px 10px 34px rgba(2, 6, 23, 0.22);
    gap: 14px;
}
.dashboard-nav-heading { padding-left: 4px; font-size: 10px; letter-spacing: 1.2px; }
.dashboard-nav-links { gap: 5px; }
.dashboard-nav-link { min-height: 44px; border-radius: 11px; font-size: 14px; font-weight: 600; padding: 0 12px; }
.dashboard-nav-link.active { box-shadow: 0 8px 18px rgba(3, 105, 161, 0.18); }

.station-summary-grid { gap: 14px; }
.station-summary-card {
    padding: 20px;
    border-color: color-mix(in srgb, var(--border) 88%, transparent);
    border-radius: 20px;
    background: var(--card);
    box-shadow: 0 12px 28px -24px rgba(15, 23, 42, 0.45);
}
.station-summary-name { color: var(--text) !important; font-size: 18px; font-weight: 700; letter-spacing: -0.35px; }
.station-summary-name::before { width: 7px; height: 7px; margin-right: 9px; box-shadow: none; }
.station-summary-card:nth-child(1) .station-summary-name::before { background: #fb7185; }
.station-summary-card:nth-child(2) .station-summary-name::before { background: #f59e0b; }
.station-summary-card:nth-child(3) .station-summary-name::before { background: #22b8cf; }
.station-summary-card:nth-child(4) .station-summary-name::before { background: #8b7cf6; }
.station-summary-live { color: var(--muted); font-size: 8px; font-weight: 700; letter-spacing: 0.8px; }
.station-summary-live::before { width: 5px; height: 5px; box-shadow: none; }
.station-summary-metrics { gap: 16px 18px; margin-top: 20px; }
.station-summary-metric { padding-left: 9px; }
.station-summary-metric::after, .station-summary-metric::before { display: none !important; }
.station-summary-metric:nth-child(1) { border-left: 2px solid #94a3b8; }
.station-summary-metric:nth-child(2) { border-left: 2px solid #60a5fa; }
.station-summary-metric:nth-child(3) { border-left: 2px solid #2dd4bf; }
.station-summary-metric:nth-child(4) { border-left: 2px solid #a78bfa; }
.station-summary-label { color: var(--muted); font-size: 9px; font-weight: 600; letter-spacing: 0.8px; }
.station-summary-value,
.station-summary-metric:nth-child(2) .station-summary-value,
.station-summary-metric:nth-child(3) .station-summary-value,
.station-summary-metric:nth-child(4) .station-summary-value {
    color: var(--text);
    margin-top: 5px;
    font-family: 'Outfit', sans-serif;
    font-size: clamp(19px, 2.1vw, 26px);
    font-weight: 600;
    letter-spacing: -0.8px;
    line-height: 1;
    font-variant-numeric: tabular-nums lining-nums;
}
body:not(.is-night) .station-summary-card { background: #ffffff; border-color: #d8e1ea; box-shadow: 0 12px 25px -24px rgba(15, 23, 42, 0.42); }
body:not(.is-night) .dashboard-nav-drawer { background: #ffffff; }

@media screen and (min-width: 768px) {
    .station-summary-grid { gap: 18px; }
    .station-summary-card { padding: 28px; }
    .station-summary-name { font-size: 21px; }
    .station-summary-metrics { gap: 30px 24px; margin-top: 34px; }
    .station-summary-value,
    .station-summary-metric:nth-child(2) .station-summary-value,
    .station-summary-metric:nth-child(3) .station-summary-value,
    .station-summary-metric:nth-child(4) .station-summary-value { font-size: clamp(24px, 2vw, 30px); }
}

@media screen and (max-width: 430px) {
    .dashboard-nav-drawer { width: min(248px, 66vw); }
    .station-summary-card { padding: 18px; border-radius: 18px; }
    .station-summary-name { font-size: 18px; }
    .station-summary-metrics { gap: 16px 12px; margin-top: 18px; }
    .station-summary-value,
    .station-summary-metric:nth-child(2) .station-summary-value,
    .station-summary-metric:nth-child(3) .station-summary-value,
    .station-summary-metric:nth-child(4) .station-summary-value { font-size: 21px; }
}

/* Summary data emphasis — colour is reserved for rainfall and rain-rate values. */
.station-summary-metric { padding-left: 10px; }
.station-summary-metric:nth-child(1) { border-left-color: #94a3b8; }
.station-summary-metric:nth-child(2) { border-left-color: #38bdf8; }
.station-summary-metric:nth-child(3) { border-left-color: #2dd4bf; }
.station-summary-metric:nth-child(4) { border-left-color: #a78bfa; }
.station-summary-metric:nth-child(odd)::after {
    display: block !important;
    content: '';
    position: absolute;
    top: 3px;
    right: -9px;
    bottom: 3px;
    width: 1px;
    background: linear-gradient(to bottom, transparent, var(--border) 18%, var(--border) 82%, transparent);
}
.station-summary-metric:nth-child(n+3)::before {
    display: block !important;
    content: '';
    position: absolute;
    top: -9px;
    right: 0;
    left: 0;
    height: 1px;
    background: linear-gradient(to right, transparent, var(--border) 10%, var(--border) 90%, transparent);
}
.station-summary-metric:nth-child(2) .station-summary-label,
.station-summary-metric:nth-child(2) .station-summary-value { color: #38bdf8; }
.station-summary-metric:nth-child(3) .station-summary-label,
.station-summary-metric:nth-child(3) .station-summary-value { color: #2dd4bf; }
.station-summary-metric:nth-child(4) .station-summary-label,
.station-summary-metric:nth-child(4) .station-summary-value { color: #a78bfa; }
body:not(.is-night) .station-summary-metric:nth-child(2) .station-summary-label,
body:not(.is-night) .station-summary-metric:nth-child(2) .station-summary-value { color: #0284c7; }
body:not(.is-night) .station-summary-metric:nth-child(3) .station-summary-label,
body:not(.is-night) .station-summary-metric:nth-child(3) .station-summary-value { color: #0f766e; }
body:not(.is-night) .station-summary-metric:nth-child(4) .station-summary-label,
body:not(.is-night) .station-summary-metric:nth-child(4) .station-summary-value { color: #6d28d9; }

@media screen and (max-width: 767px) {
    .station-summary-grid { gap: 14px; }
    .station-summary-card { min-height: 204px; padding: 22px; border-radius: 20px; }
    .station-summary-name { font-size: 21px; }
    .station-summary-metrics { gap: 22px 16px; margin-top: 24px; }
    .station-summary-label { font-size: 10px; font-weight: 600; }
    .station-summary-value,
    .station-summary-metric:nth-child(2) .station-summary-value,
    .station-summary-metric:nth-child(3) .station-summary-value,
    .station-summary-metric:nth-child(4) .station-summary-value { font-size: 25px; }
}

@media screen and (max-width: 430px) {
    .station-summary-card { min-height: 198px; padding: 20px; }
    .station-summary-name { font-size: 20px; }
    .station-summary-metrics { gap: 20px 14px; margin-top: 22px; }
    .station-summary-value,
    .station-summary-metric:nth-child(2) .station-summary-value,
    .station-summary-metric:nth-child(3) .station-summary-value,
    .station-summary-metric:nth-child(4) .station-summary-value { font-size: 23px; }
}

/* Fluid density: cards use their content height instead of a fixed desktop slab. */
.station-summary-grid { gap: clamp(12px, 1.4vw, 18px); }
.station-summary-card {
    min-height: 0 !important;
    padding: clamp(19px, 2vw, 26px);
    border-radius: 18px;
}
.station-summary-name { font-weight: 600; }
.station-summary-live { font-weight: 600; }
.station-summary-metrics { margin-top: clamp(20px, 2.2vw, 28px); gap: clamp(18px, 2vw, 25px) clamp(14px, 1.6vw, 22px); }
.station-summary-label { font-weight: 500; letter-spacing: 0.9px; }
.station-summary-value,
.station-summary-metric:nth-child(2) .station-summary-value,
.station-summary-metric:nth-child(3) .station-summary-value,
.station-summary-metric:nth-child(4) .station-summary-value {
    font-size: clamp(21px, 1.75vw, 28px);
    font-weight: 500;
    letter-spacing: -1px;
}
.station-summary-metric:nth-child(odd)::after { opacity: 0.62; }
.station-summary-metric:nth-child(n+3)::before { opacity: 0.62; }

@media screen and (min-width: 768px) {
    .station-summary-grid {
        min-height: 0;
        grid-template-rows: none;
    }
    .station-summary-card { padding: clamp(22px, 2vw, 28px); }
}

@media screen and (max-width: 767px) {
    .station-summary-grid { grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); }
    .station-summary-card { padding: clamp(18px, 5vw, 22px); }
    .station-summary-name { font-size: clamp(18px, 5.4vw, 21px); }
    .station-summary-metrics { margin-top: clamp(19px, 5vw, 24px); gap: clamp(17px, 4.8vw, 22px) clamp(12px, 3.5vw, 16px); }
    .station-summary-value,
    .station-summary-metric:nth-child(2) .station-summary-value,
    .station-summary-metric:nth-child(3) .station-summary-value,
    .station-summary-metric:nth-child(4) .station-summary-value { font-size: clamp(20px, 6vw, 24px); }
}

/* Hybrid Station Summary: the reference palette with the current fluid, lighter layout. */
.station-summary-card:nth-child(1) .station-summary-name { color: #fb7185 !important; }
.station-summary-card:nth-child(2) .station-summary-name { color: #fbbf24 !important; }
.station-summary-card:nth-child(3) .station-summary-name { color: #22d3ee !important; }
.station-summary-card:nth-child(4) .station-summary-name { color: #a78bfa !important; }
.station-summary-name { font-weight: 700; }
.station-summary-value,
.station-summary-metric:nth-child(2) .station-summary-value,
.station-summary-metric:nth-child(3) .station-summary-value,
.station-summary-metric:nth-child(4) .station-summary-value { font-family: 'Sora', 'Outfit', sans-serif; }
.station-summary-metric:nth-child(2) { border-left-color: #38bdf8; }
.station-summary-metric:nth-child(3) { border-left-color: #2dd4bf; }
.station-summary-metric:nth-child(4) { border-left-color: #f472b6; }
.station-summary-metric:nth-child(2) .station-summary-label,
.station-summary-metric:nth-child(2) .station-summary-value { color: #38bdf8; }
.station-summary-metric:nth-child(3) .station-summary-label,
.station-summary-metric:nth-child(3) .station-summary-value { color: #2dd4bf; }
.station-summary-metric:nth-child(4) .station-summary-label,
.station-summary-metric:nth-child(4) .station-summary-value { color: #f472b6; }
body:not(.is-night) .station-summary-card:nth-child(1) .station-summary-name { color: #e11d48 !important; }
body:not(.is-night) .station-summary-card:nth-child(2) .station-summary-name { color: #b45309 !important; }
body:not(.is-night) .station-summary-card:nth-child(3) .station-summary-name { color: #0891b2 !important; }
body:not(.is-night) .station-summary-card:nth-child(4) .station-summary-name { color: #7c3aed !important; }
body:not(.is-night) .station-summary-metric:nth-child(4) .station-summary-label,
body:not(.is-night) .station-summary-metric:nth-child(4) .station-summary-value { color: #db2777; }

/* Rain Radar Station Summary — final hierarchy: temperature ring, rainfall,
   then the two rain-rate values. The ring is intentionally always complete;
   it is a temperature frame, not a percentage indicator. */
.station-summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: clamp(12px, 1.5vw, 18px); }
.station-summary-radar-card { min-height: 0 !important; padding: clamp(18px, 2vw, 24px); overflow: hidden; border: 1px solid color-mix(in srgb, var(--border) 86%, #38bdf8 14%); border-radius: 20px; background: var(--card); box-shadow: 0 14px 30px -25px rgba(2, 6, 23, 0.7); cursor: pointer; }
.station-summary-radar-card.is-rain-leader { border-color: rgba(56, 189, 248, 0.42); background: radial-gradient(330px 180px at 100% 0%, rgba(56, 189, 248, 0.13), transparent 70%), var(--card); }
.station-summary-radar-card:focus-visible { outline: 3px solid rgba(56, 189, 248, 0.55); outline-offset: 3px; }
.station-summary-radar-header { display: flex; align-items: center; gap: 8px; min-width: 0; }
.station-summary-rank { flex: 0 0 auto; color: #76d8ff; font-size: 10px; font-weight: 700; letter-spacing: 0.08em; }
.station-summary-radar-name { display: flex; align-items: center; gap: 8px; min-width: 0; color: var(--text); font-size: clamp(16px, 1.6vw, 20px); font-weight: 700; letter-spacing: -0.45px; white-space: nowrap; }
.station-summary-radar-name::before { content: ''; flex: 0 0 auto; width: 7px; height: 7px; border-radius: 50%; background: var(--station-mark); box-shadow: 0 0 9px color-mix(in srgb, var(--station-mark) 72%, transparent); }
.station-summary-radar-card.station-radar-kknagar { --station-mark: #fb7185; }
.station-summary-radar-card.station-radar-neelangarai { --station-mark: #fbbf24; }
.station-summary-radar-card.station-radar-ayyapakkam { --station-mark: #22d3ee; }
.station-summary-radar-card.station-radar-sanatorium { --station-mark: #a78bfa; }
.station-summary-radar-card.station-radar-annanagar { --station-mark: #34d399; }
.station-summary-radar-card.station-radar-chromepet { --station-mark: #f59e0b; }

/* Centre the odd last card across the full width */
.station-summary-radar-card:last-child:nth-child(odd) { grid-column: 1 / -1; }

.station-summary-radar-live { margin-left: auto; flex: 0 0 auto; color: var(--muted); font-size: 9px; font-weight: 600; letter-spacing: 0.08em; }
.station-summary-radar-live::before { content: ''; display: inline-block; width: 6px; height: 6px; margin-right: 5px; border-radius: 50%; background: #34d399; box-shadow: 0 0 8px rgba(52, 211, 153, 0.58); }
.station-summary-radar-main { display: grid; grid-template-columns: 98px minmax(0, 1fr); align-items: center; gap: clamp(15px, 2vw, 22px); margin: clamp(18px, 2vw, 23px) 0 17px; }
.station-summary-temp-orb { position: relative; display: grid; place-items: center; width: 98px; height: 98px; border-radius: 50%; background: linear-gradient(135deg, #69e1ff, #278fea); box-shadow: 0 0 0 1px rgba(105, 225, 255, 0.24), 0 0 20px rgba(56, 189, 248, 0.13); }
.station-summary-temp-orb::after { content: ''; position: absolute; inset: 5px; border-radius: inherit; background: var(--card); }
.station-summary-temp-orb-value { z-index: 1; color: var(--text); font-family: 'Sora', 'Outfit', sans-serif; font-size: 22px; font-weight: 500; letter-spacing: -1.3px; }
.station-summary-temp-orb-label { position: absolute; z-index: 1; top: 61px; color: var(--muted); font-size: 8px; font-weight: 700; letter-spacing: 0.1em; }
.station-summary-rain-label { color: #8ab4d2; font-size: 9px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; }
.station-summary-rain-value { display: block; margin-top: 5px; color: #42cfff; font-family: 'Sora', 'Outfit', sans-serif; font-size: clamp(26px, 2.8vw, 34px); font-weight: 600; letter-spacing: -2px; line-height: 1; white-space: nowrap; }
.station-summary-rain-value small { color: var(--muted); font-size: 12px; font-weight: 500; letter-spacing: -0.3px; }
.station-summary-radar-rates { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding-top: 14px; border-top: 1px solid var(--line); }
.station-summary-radar-rate { min-width: 0; padding-left: 10px; border-left: 2px solid #2dd4bf; }
.station-summary-radar-rate.max { border-left-color: #a78bfa; }
.station-summary-radar-rate-label { display: block; color: #6ee7d4; font-size: 9px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; white-space: nowrap; }
.station-summary-radar-rate.max .station-summary-radar-rate-label { color: #c4b5fd; }
.station-summary-radar-rate-value { display: block; margin-top: 5px; color: #2dd4bf; font-family: 'Sora', 'Outfit', sans-serif; font-size: clamp(22px, 2.4vw, 28px); font-weight: 500; letter-spacing: -1px; white-space: nowrap; }
.station-summary-radar-rate.max .station-summary-radar-rate-value { color: #a78bfa; }
.station-summary-radar-rate-value small { color: var(--muted); font-size: 10px; font-weight: 500; letter-spacing: 0; }
body:not(.is-night) .station-summary-radar-card { background: #fff; border-color: #d7e2ed; }
body:not(.is-night) .station-summary-radar-card.is-rain-leader { background: radial-gradient(330px 180px at 100% 0%, rgba(56, 189, 248, 0.10), transparent 70%), #fff; border-color: #93d8f5; }
@media screen and (max-width: 767px) { .station-summary-grid { grid-template-columns: 1fr; gap: 12px; } .station-summary-radar-card { padding: 18px; border-radius: 18px; cursor: default; } .station-summary-radar-main { grid-template-columns: 84px minmax(0, 1fr); gap: 15px; margin: 16px 0 14px; } .station-summary-temp-orb { width: 84px; height: 84px; } .station-summary-temp-orb-value { font-size: 20px; } .station-summary-temp-orb-label { top: 52px; } .station-summary-rain-value { font-size: 33px; } .station-summary-radar-rates { gap: 10px; padding-top: 12px; } }

/* Final Radar composition: temperature is readable normally; rainfall owns the circle. */
.station-summary-radar-card { padding: clamp(22px, 2.2vw, 30px); }
.station-summary-radar-main { grid-template-columns: minmax(130px, 1fr) minmax(150px, .9fr); gap: clamp(28px, 4vw, 58px); min-height: 130px; margin: clamp(22px, 2.5vw, 32px) 0 22px; }
.station-summary-temp-orb { display: none; }
.station-summary-temp-readout { display: flex; flex-direction: column; justify-content: center; min-width: 0; align-self: stretch; }
.station-summary-temp-label { color: var(--muted); font-size: 10px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; }
.station-summary-temp-value { display: block; margin-top: 7px; color: var(--text); font-family: 'Sora', 'Outfit', sans-serif; font-size: clamp(36px, 3.4vw, 49px); font-weight: 500; letter-spacing: -2.8px; line-height: .95; white-space: nowrap; }
.station-summary-temp-value small { color: var(--muted); font-size: 15px; font-weight: 500; letter-spacing: -.4px; }
.station-summary-rain-core { display: grid; place-items: center; justify-self: end; position: relative; width: clamp(122px, 11vw, 142px); height: clamp(122px, 11vw, 142px); border-radius: 50%; background: linear-gradient(145deg, #65e4ff, #268ce7); box-shadow: 0 0 0 1px rgba(103, 228, 255, .23), 0 0 28px rgba(56, 189, 248, .18); }
.station-summary-rain-core::before { content: ''; position: absolute; inset: 6px; border-radius: inherit; background: var(--card); }
.station-summary-rain-core::after { content: ''; position: absolute; inset: 14px; border: 1px solid rgba(116, 223, 255, .16); border-radius: inherit; }
.station-summary-rain-label { position: absolute; z-index: 1; top: 36px; color: #91c4df; font-size: 9px; font-weight: 700; letter-spacing: .13em; text-transform: uppercase; }
.station-summary-rain-value { position: relative; z-index: 1; display: block; margin: 14px 0 0; color: #50d5ff; font-size: clamp(32px, 3.2vw, 43px); font-weight: 600; letter-spacing: -2.6px; line-height: 1; }
.station-summary-rain-value small { display: block; margin-top: 3px; color: var(--muted); font-size: 10px; font-weight: 600; letter-spacing: .04em; text-align: center; }
.station-summary-radar-rates { gap: clamp(14px, 3vw, 34px); padding-top: 18px; }
.station-summary-radar-rate { padding-left: 13px; }
.station-summary-radar-rate-label { font-size: 10px; }
.station-summary-radar-rate-value { font-size: clamp(22px, 2.2vw, 27px); margin-top: 7px; }
@media screen and (min-width: 768px) { .station-summary-radar-card { min-height: 338px; } }
@media screen and (max-width: 767px) {
    .station-summary-radar-card { padding: 20px; }
    .station-summary-radar-main { grid-template-columns: minmax(106px, 1fr) 122px; min-height: 122px; gap: 14px; margin: 19px 0 18px; }
    .station-summary-temp-label { font-size: 9px; }
    .station-summary-temp-value { font-size: clamp(35px, 10vw, 43px); }
    .station-summary-rain-core { width: 122px; height: 122px; }
    .station-summary-rain-label { top: 31px; }
    .station-summary-rain-value { font-size: 36px; }
    .station-summary-radar-rates { gap: 12px; padding-top: 15px; }
    .station-summary-radar-rate { padding-left: 11px; }
    .station-summary-radar-rate-value { font-size: 22px; }
}
@media screen and (max-width: 360px) {
    .station-summary-radar-main { grid-template-columns: minmax(94px, 1fr) 108px; gap: 9px; }
    .station-summary-rain-core { width: 108px; height: 108px; }
    .station-summary-rain-label { top: 27px; }
    .station-summary-rain-value { font-size: 31px; }
}

/* Compact rainfall beacon: a quieter alternative to the oversized radar ring. */
.station-summary-radar-card { padding: clamp(19px, 1.8vw, 24px); }
.station-summary-radar-main { grid-template-columns: minmax(132px, 1fr) minmax(142px, .8fr); min-height: 96px; gap: clamp(22px, 3vw, 46px); margin: 18px 0 17px; }
.station-summary-rain-core {
    justify-self: end;
    width: clamp(132px, 11vw, 156px);
    height: 94px;
    overflow: hidden;
    border: 1px solid rgba(86, 214, 255, 0.27);
    border-radius: 17px;
    background: linear-gradient(135deg, rgba(31, 123, 202, 0.24), rgba(22, 41, 70, 0.78));
    box-shadow: inset 0 1px 0 rgba(129, 232, 255, 0.12), 0 10px 22px -17px rgba(56, 189, 248, 0.6);
}
.station-summary-rain-core::before { content: ''; position: absolute; inset: 0; border-radius: inherit; background: linear-gradient(90deg, rgba(68, 213, 255, 0.2), transparent 48%); }
.station-summary-rain-core::after { content: ''; position: absolute; right: 12px; bottom: 11px; left: 12px; height: 2px; border: 0; border-radius: 999px; background: linear-gradient(90deg, #2597e9, #62e3ff, rgba(98, 227, 255, 0.1)); }
.station-summary-rain-label { top: 16px; left: 15px; color: #9ddaf0; }
.station-summary-rain-value { margin: 27px 0 0; font-size: clamp(30px, 3vw, 39px); }
.station-summary-rain-value small { display: inline; margin-left: 3px; color: #a7c7dc; font-size: 11px; letter-spacing: -.1px; }
.station-summary-radar-rates { padding-top: 14px; }
@media screen and (min-width: 768px) { .station-summary-radar-card { min-height: 274px; } }
@media screen and (max-width: 767px) {
    .station-summary-radar-card { padding: 16px 18px; }
    .station-summary-radar-main { grid-template-columns: minmax(111px, 1fr) 124px; min-height: 84px; gap: 14px; margin: 14px 0 12px; }
    .station-summary-rain-core { width: 124px; height: 84px; border-radius: 15px; }
    .station-summary-rain-label { top: 13px; left: 13px; }
    .station-summary-rain-value { margin-top: 24px; font-size: 33px; }
    .station-summary-rain-core::after { right: 11px; bottom: 9px; left: 11px; }
    .station-summary-radar-rates { padding-top: 11px; }
}
@media screen and (max-width: 360px) {
    .station-summary-radar-main { grid-template-columns: minmax(100px, 1fr) 114px; gap: 10px; }
    .station-summary-rain-core { width: 114px; }
}

/* Option A: equal temperature and rain readings on one aligned, laser-guided grid. */
.station-summary-radar-card { padding: clamp(19px, 2vw, 25px); }
.station-summary-radar-main {
    grid-template-columns: minmax(0, 1fr) 1px minmax(0, 1fr);
    align-items: center;
    min-height: 94px;
    gap: clamp(18px, 2.6vw, 32px);
    margin: 18px 0 16px;
}
.station-summary-temp-readout,
.station-summary-rain-core {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-self: stretch;
    min-width: 0;
}
.station-summary-temp-rain-divider {
    align-self: stretch;
    width: 1px;
    background: linear-gradient(to bottom, transparent, rgba(68, 213, 255, 0.68) 18%, rgba(68, 213, 255, 0.68) 82%, transparent);
    box-shadow: 0 0 11px rgba(56, 189, 248, 0.25);
}
.station-summary-rain-core {
    position: static;
    justify-self: stretch;
    align-items: flex-start;
    width: auto;
    height: auto;
    overflow: visible;
    border: 0;
    border-radius: 0;
    background: none;
    box-shadow: none;
}
.station-summary-rain-core::before,
.station-summary-rain-core::after { display: none; }
.station-summary-rain-label {
    position: static;
    text-align: left;
    color: #91c4df;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: .12em;
    text-transform: uppercase;
}
.station-summary-rain-value {
    position: static;
    display: block;
    margin: 7px 0 0;
    color: #50d5ff;
    font-size: clamp(36px, 3.4vw, 49px);
    font-weight: 500;
    letter-spacing: -2.8px;
    line-height: .95;
    text-align: left;
    white-space: nowrap;
}
.station-summary-rain-value small {
    display: inline;
    margin: 0 0 0 2px;
    color: #9eb5ce;
    font-size: 15px;
    font-weight: 500;
    letter-spacing: -.4px;
    text-align: left;
}
.station-summary-radar-rates {
    position: relative;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    margin-top: 0;
    padding-top: 14px;
    border-top: 1px solid rgba(119, 158, 198, .18);
}
.station-summary-radar-rates::after {
    content: '';
    position: absolute;
    top: 14px;
    bottom: 0;
    left: 50%;
    width: 1px;
    background: linear-gradient(to bottom, rgba(113, 221, 255, .48), transparent);
}
.station-summary-radar-rate + .station-summary-radar-rate { padding-left: clamp(18px, 2.6vw, 32px); }
.station-summary-radar-rate.max { border-left: 0; }
@media screen and (min-width: 768px) { .station-summary-radar-card { min-height: 252px; } }
@media screen and (max-width: 767px) {
    .station-summary-radar-card { padding: 16px 18px; }
    .station-summary-radar-main { min-height: 78px; gap: 14px; margin: 13px 0 11px; }
    .station-summary-temp-value,
    .station-summary-rain-value { font-size: clamp(34px, 9.4vw, 40px); }
    .station-summary-radar-rates { padding-top: 10px; }
    .station-summary-radar-rates::after { top: 10px; }
    .station-summary-radar-rate + .station-summary-radar-rate { padding-left: 16px; }
}
@media screen and (max-width: 360px) {
    .station-summary-radar-main { gap: 10px; }
    .station-summary-radar-rate + .station-summary-radar-rate { padding-left: 12px; }
}

/* One shared grid prevents legacy RR accents and padding from shifting the values. */
.station-summary-radar-rates {
    grid-template-columns: minmax(0, 1fr) 1px minmax(0, 1fr);
    column-gap: clamp(18px, 2.6vw, 32px);
}
.station-summary-radar-rate,
.station-summary-radar-rate.max,
.station-summary-radar-rate + .station-summary-radar-rate {
    padding-left: 0;
    border-left: 0;
}
.station-summary-radar-rate:first-child { grid-column: 1; }
.station-summary-radar-rate.max { grid-column: 3; }
@media screen and (max-width: 767px) {
    .station-summary-radar-rates { column-gap: 14px; }
    .station-summary-radar-rate,
    .station-summary-radar-rate.max,
    .station-summary-radar-rate + .station-summary-radar-rate { padding-left: 0; }
}
@media screen and (max-width: 360px) {
    .station-summary-radar-rates { column-gap: 10px; }
}

/* Station-aware navigation: only KK Nagar has a historical archive today. */
#tab-hist[hidden] { display: none !important; }
@media screen and (max-width: 767px) {
    .container > .nav-tabs.history-unavailable { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

/* Summary-inspired live values: lighter, calmer, and easier to scan. */
.main-val,
.main-val span,
.cell-val,
.pod-val,
.pro-val,
#mx, #mn, #mw, #mg,
#r_rate, #mr, #rf, #h_val, #d_val,
#r_month, #r_swm, #r_year,
#sol, #uv {
    font-family: 'Sora', 'Outfit', sans-serif !important;
    font-weight: 500 !important;
    letter-spacing: -1.1px;
}
.main-val { font-size: clamp(44px, 4.2vw, 52px); letter-spacing: -2.5px; }
.unit { font-family: 'Sora', 'Outfit', sans-serif; font-weight: 500; }
#mx, #mn { font-size: 20px !important; }
.cell-val { font-size: 14px; }

/* Peak times retain hierarchy without crowding the measurement. */
.time-mark {
    margin-left: 9px;
    font-size: 10px;
    font-weight: 500;
    letter-spacing: 0;
    white-space: nowrap;
    opacity: 0.7;
}

/* Restore hierarchy for daily extremes and the 24H Summary without returning
   the whole dashboard to the former heavy-weight look. */
#mx, #mn { font-size: 22px !important; font-weight: 600 !important; }
.pro-val { font-size: 22px; font-weight: 600 !important; }

/* Give secondary metrics a little more breathing room on compact screens. */
.modular-inline-stack { gap: 8px; }
.modular-cell { padding: 17px 10px; }
.cell-lbl { margin-bottom: 6px; }
#rf, #h_val, #d_val, #mw, #mg,
#r_month, #r_swm, #r_year {
    font-size: 16px;
    font-weight: 500 !important;
    letter-spacing: -0.55px;
}
@media screen and (max-width: 767px) {
    .main-val { font-size: clamp(34px, 10vw, 42px); }
    #mx, #mn { font-size: clamp(16px, 5.1vw, 21px) !important; }
    .pro-val { font-size: clamp(15px, 4.8vw, 19px); }
    #rf, #h_val, #d_val, #mw, #mg,
    #r_month, #r_swm, #r_year { font-size: clamp(15px, 4.3vw, 17px); }
    .time-mark { margin-left: 7px; font-size: 9px; }
}

</style>
<style>
.rain-head { display:flex; align-items:center; justify-content:flex-start; gap:0; flex-wrap:wrap; }
.rain-swap-btn { all:unset; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; width:22px; height:22px; margin-left:8px; border-radius:6px; background:rgba(148,163,184,0.14); color:#93c5fd; vertical-align:middle; transition:background .2s; }
.rain-swap-btn:hover, .rain-swap-btn:focus-visible { background:rgba(148,163,184,0.26); }
.rain-imd-box { margin-top:8px; font-size:11px; color:var(--muted, #94a3b8); }
.rain-imd-list { margin-top:6px; display:grid; gap:2px; }
.rain-imd-row { display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px dashed rgba(148,163,184,0.2); }
.rain-imd-empty { opacity:.7; padding:4px 0; }

/* Rain Observatory — animated only when the readings say rain is active. */
.rain-observation { margin-top:12px; padding:10px 12px; border:1px solid color-mix(in srgb, var(--border) 78%, #38bdf8 22%); border-radius:12px; background:linear-gradient(105deg, color-mix(in srgb, var(--card) 92%, #0b3452 8%), var(--card)); }
.rain-observation-top { display:flex; align-items:center; justify-content:space-between; gap:10px; }
.rain-status-chip { display:inline-flex; align-items:center; gap:6px; color:var(--muted); font-size:10px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; }
.rain-status-chip::before { content:''; width:6px; height:6px; border-radius:50%; background:#64748b; }
.rain-status-chip.is-raining { color:#67e8f9; }
.rain-status-chip.is-raining::before { background:#2dd4bf; box-shadow:0 0 0 4px rgba(45,212,191,.12); animation:rainPulse 1.7s ease-in-out infinite; }
.rain-event-detail { overflow:hidden; color:var(--muted); font-size:10px; font-weight:500; text-align:right; text-overflow:ellipsis; white-space:nowrap; }
.rain-rate-ribbon { display:grid; grid-template-columns:repeat(12, minmax(0,1fr)); align-items:end; gap:3px; height:22px; margin-top:9px; }
.rain-rate-ribbon span { display:block; min-height:3px; border-radius:999px; background:rgba(100,116,139,.28); transition:height .45s ease, background .45s ease; }
.rain-observation.has-rain { border-color:rgba(56,189,248,.42); box-shadow:0 12px 26px -24px rgba(34,211,238,.85); }
@keyframes rainPulse { 50% { box-shadow:0 0 0 7px rgba(45,212,191,0); } }

/* Station Summary network context and rain-aware cards. */
.station-summary-network-note { display:flex; align-items:center; justify-content:space-between; gap:12px; margin:0 0 14px; color:var(--muted); font-size:11px; font-weight:600; }
.station-summary-network-note strong { color:#7dd3fc; font-weight:700; }
.station-summary-radar-card.is-raining { border-color:rgba(45,212,191,.52); background:radial-gradient(330px 180px at 100% 0%, rgba(45,212,191,.12), transparent 68%), var(--card); }
.station-summary-radar-card.is-raining .station-summary-radar-live { color:#6ee7d4; }
.station-summary-rain-state { margin-top:7px; color:var(--muted); font-size:10px; font-weight:600; }
.station-summary-rain-state.is-raining { color:#5eead4; }
.station-summary-rain-state.is-raining::before { content:'●'; margin-right:5px; color:#2dd4bf; animation:rainPulse 1.7s ease-in-out infinite; }
@media screen and (max-width:767px) { .rain-observation { padding:9px 10px; } .rain-event-detail { max-width:48%; font-size:9px; } .station-summary-network-note { margin-bottom:10px; font-size:10px; } }

/* Dedicated Rain Focus observatory. */
.rain-focus-panel { display:none; margin-top:22px; padding:20px; border:1px solid rgba(80,213,255,.25); border-radius:18px; background:radial-gradient(500px 250px at 100% 0%, rgba(56,189,248,.12), transparent 70%), rgba(10,25,43,.58); }
.rain-focus-top { display:flex; justify-content:space-between; align-items:end; gap:12px; }.rain-focus-kicker { display:block; color:#7dd3fc; font-size:10px; font-weight:700; letter-spacing:.12em; text-transform:uppercase; }.rain-focus-state { display:block; margin-top:5px; color:var(--text); font-size:20px; font-weight:650; }.rain-focus-current { color:#50d5ff; font-size:18px; font-weight:650; }
.rain-bands { display:grid; grid-template-columns:repeat(5,1fr); gap:5px; margin-top:18px; }.rain-bands span { position:relative; padding:8px 3px; border:1px solid rgba(148,163,184,.14); border-radius:10px; color:var(--muted); font-size:8px; font-weight:600; line-height:1.25; text-align:center; }.rain-bands b { display:block; color:var(--text); font-size:9px; }.rain-bands span::before { content:''; position:absolute; top:0; right:7px; left:7px; height:3px; border-radius:99px; background:#475569; }.rain-bands .is-active { color:#e0f2fe; border-color:#38bdf8; background:rgba(56,189,248,.11); }.rain-bands .is-active::before { background:#38bdf8; }
.rain-focus-totals { display:grid; grid-template-columns:repeat(5,1fr); gap:8px; margin-top:15px; }.rain-focus-totals div { min-width:0; padding:10px; border-radius:11px; background:rgba(15,23,42,.42); }.rain-focus-totals span { display:block; overflow:hidden; color:var(--muted); font-size:8px; font-weight:700; letter-spacing:.08em; text-overflow:ellipsis; text-transform:uppercase; white-space:nowrap; }.rain-focus-totals strong { display:inline-block; margin-top:5px; color:var(--text); font-size:20px; font-weight:600; letter-spacing:-1px; }.rain-focus-totals small { color:var(--muted); font-size:9px; font-weight:600; }
.rain-spell-insights { margin-top:20px; padding-top:17px; border-top:1px solid rgba(125,211,252,.18); }.rain-spell-insights h3 { margin:0 0 10px; color:#7dd3fc; font-size:10px; font-weight:750; letter-spacing:.11em; text-transform:uppercase; }.rain-spell-grid { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); overflow:hidden; border:1px solid rgba(125,211,252,.20); border-radius:15px; background:linear-gradient(115deg,rgba(30,58,88,.24),rgba(15,23,42,.18)); box-shadow:inset 0 1px 0 rgba(186,230,253,.05); }.rain-spell-grid > div { position:relative; min-width:0; padding:14px 13px; }.rain-spell-grid > div + div { border-left:1px solid rgba(125,211,252,.15); }.rain-spell-grid > div::before { content:''; position:absolute; top:0; right:13px; left:13px; height:2px; border-radius:99px; background:rgba(125,211,252,.24); }.rain-spell-grid span { display:block; overflow:hidden; color:var(--muted); font-size:8px; font-weight:700; letter-spacing:.09em; text-overflow:ellipsis; text-transform:uppercase; white-space:nowrap; }.rain-spell-grid strong { display:block; overflow:hidden; margin-top:7px; color:var(--text); font-size:21px; font-weight:700; font-variant-numeric:tabular-nums; letter-spacing:-.8px; text-overflow:ellipsis; white-space:nowrap; }.rain-spell-grid > div:nth-child(1) strong { color:#7dd3fc; }.rain-spell-grid > div:nth-child(2) strong { color:#67e8f9; }.rain-spell-grid > div:nth-child(5) strong { color:#c4b5fd; }
.rain-focus-chart-head { display:flex; justify-content:space-between; margin:18px 2px 8px; color:var(--muted); font-size:9px; font-weight:700; letter-spacing:.1em; text-transform:uppercase; }.rain-focus-chart-head span:last-child { color:#7dd3fc; }.rain-focus-chart { height:190px; padding:7px 4px 0; border-radius:12px; background:rgba(2,6,23,.18); }.rain-focus-chart canvas { width:100% !important; height:100% !important; }
body.dashboard-layout-rain #page-dashboard .grid-system { display:block; width:min(1120px,100%); max-width:none; margin:0 auto 30px; } body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(1), body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(2), body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(4), body.dashboard-layout-rain #page-dashboard .sub-tabs-section { display:none !important; } body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) { display:flex; min-height:0; padding:clamp(8px,2vw,20px) !important; border:0 !important; border-radius:0 !important; background:transparent !important; box-shadow:none !important; } body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) > .mod-divider, body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) > .modular-inline-stack, body.dashboard-layout-rain #page-dashboard .rain-observation { display:none !important; } body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) .row-block { margin:12px 0 8px; } body.dashboard-layout-rain .rain-focus-panel { display:block; margin-top:16px; padding:22px 0 0; border:0; border-top:1px solid rgba(125,211,252,.22); border-radius:0; background:transparent; } body.dashboard-layout-rain .rain-focus-chart { border-top:1px solid rgba(125,211,252,.12); border-radius:0; background:transparent; }
/* Rain Focus must remain high-contrast in the matte light theme; the dark
   observatory colours above are deliberately overridden rather than inherited. */
body:not(.is-night).dashboard-layout-rain .rain-focus-panel { border-top-color:rgba(2,105,161,.24); }
body:not(.is-night).dashboard-layout-rain .rain-focus-kicker,
body:not(.is-night).dashboard-layout-rain .rain-spell-insights h3,
body:not(.is-night).dashboard-layout-rain .rain-focus-chart-head span:last-child { color:#0369a1; }
body:not(.is-night).dashboard-layout-rain .rain-bands span { border-color:#cbd5e1; color:#475569; background:rgba(255,255,255,.42); }
body:not(.is-night).dashboard-layout-rain .rain-bands b { color:#1e293b; }
body:not(.is-night).dashboard-layout-rain .rain-bands span::before { background:#94a3b8; }
body:not(.is-night).dashboard-layout-rain .rain-bands .is-active { color:#075985; border-color:#0284c7; background:#e0f2fe; box-shadow:0 7px 18px -15px rgba(3,105,161,.7); }
body:not(.is-night).dashboard-layout-rain .rain-bands .is-active::before { background:#0284c7; }
body:not(.is-night).dashboard-layout-rain .rain-focus-totals > div { background:rgba(255,255,255,.68); border:1px solid #cbd5e1; box-shadow:0 7px 18px -18px rgba(15,23,42,.45); }
body:not(.is-night).dashboard-layout-rain .rain-focus-totals span,
body:not(.is-night).dashboard-layout-rain .rain-focus-totals small,
body:not(.is-night).dashboard-layout-rain .rain-spell-grid span,
body:not(.is-night).dashboard-layout-rain .rain-focus-chart-head { color:#475569; }
body:not(.is-night).dashboard-layout-rain .rain-spell-insights { border-top-color:#cbd5e1; }
body:not(.is-night).dashboard-layout-rain .rain-spell-grid { border-color:#bfdbfe; background:linear-gradient(105deg,rgba(255,255,255,.84),rgba(224,242,254,.54)); box-shadow:0 12px 28px -25px rgba(15,23,42,.58),inset 0 1px 0 rgba(255,255,255,.9); }
body:not(.is-night).dashboard-layout-rain .rain-spell-grid > div + div { border-left-color:#cbd5e1; }
body:not(.is-night).dashboard-layout-rain .rain-spell-grid > div::before { background:#7dd3fc; }
body:not(.is-night).dashboard-layout-rain .rain-spell-grid > div:nth-child(1) strong { color:#0369a1; }
body:not(.is-night).dashboard-layout-rain .rain-spell-grid > div:nth-child(2) strong { color:#0891b2; }
body:not(.is-night).dashboard-layout-rain .rain-spell-grid > div:nth-child(5) strong { color:#7c3aed; }
body:not(.is-night).dashboard-layout-rain .rain-focus-chart { background:rgba(255,255,255,.38); border-top-color:#cbd5e1; }
body.dashboard-layout-minimal #page-dashboard .sub-tabs-section { display:none !important; } body.dashboard-layout-minimal #page-dashboard .grid-system { grid-template-columns:repeat(2,minmax(0,1fr)) !important; gap:0; padding:7px; overflow:hidden; border:1px solid rgba(80,213,255,.25); border-radius:24px; background:radial-gradient(520px 230px at 100% 0%,rgba(56,189,248,.12),transparent 70%),var(--card); } body.dashboard-layout-minimal #page-dashboard .card { min-height:180px; padding:22px !important; border:0 !important; border-radius:0 !important; background:transparent !important; box-shadow:none !important; } body.dashboard-layout-minimal #page-dashboard .card:nth-child(odd) { border-right:1px solid rgba(125,211,252,.16) !important; } body.dashboard-layout-minimal #page-dashboard .card:nth-child(-n+2) { border-bottom:1px solid rgba(125,211,252,.16) !important; } body.dashboard-layout-minimal #page-dashboard .card .right-panel, body.dashboard-layout-minimal #page-dashboard .card .v-line, body.dashboard-layout-minimal #page-dashboard .card .mod-divider, body.dashboard-layout-minimal #page-dashboard .card .modular-inline-stack, body.dashboard-layout-minimal #page-dashboard .card canvas, body.dashboard-layout-minimal #page-dashboard .card .sub-pill, body.dashboard-layout-minimal #page-dashboard .rain-observation { display:none !important; }
@media(max-width:767px){.rain-focus-panel{margin-top:16px;padding:18px 0 0}.rain-bands{gap:3px}.rain-bands span{font-size:7px}.rain-bands b{font-size:8px}.rain-focus-totals{grid-template-columns:repeat(2,1fr)}.rain-spell-grid{grid-template-columns:repeat(2,1fr)}.rain-spell-grid > div{padding:13px 12px}.rain-spell-grid > div:nth-child(odd){border-left:0}.rain-spell-grid > div:nth-child(3){border-top:1px solid rgba(125,211,252,.15);border-left:0}.rain-spell-grid > div:nth-child(4),.rain-spell-grid > div:nth-child(5){border-top:1px solid rgba(125,211,252,.15)}.rain-spell-grid > div:nth-child(5){grid-column:span 2}.rain-focus-chart{height:150px}body.dashboard-layout-minimal #page-dashboard .card{min-height:142px;padding:15px !important}.dashboard-nav-drawer{top:70px;bottom:auto;left:14px;width:min(250px,calc(100vw - 28px));padding:13px;border-radius:17px;transform:translateY(-10px);opacity:0;pointer-events:none}.dashboard-nav-drawer.is-open{transform:translateY(0);opacity:1;pointer-events:auto}body:not(.is-night).dashboard-layout-rain .rain-spell-grid > div:nth-child(3),body:not(.is-night).dashboard-layout-rain .rain-spell-grid > div:nth-child(4),body:not(.is-night).dashboard-layout-rain .rain-spell-grid > div:nth-child(5){border-top-color:#cbd5e1}}

/* Compact mode palette: a floating, glassy control rather than a side panel. */
.dashboard-nav-overlay { background:rgba(2,6,23,.18); }
.dashboard-nav-drawer { top:76px; bottom:auto; left:max(18px, calc((100vw - 1400px) / 2)); width:322px; padding:13px; border:1px solid color-mix(in srgb, var(--border) 78%, #38bdf8 22%); border-radius:18px; background:color-mix(in srgb, var(--card) 93%, #07111f 7%); box-shadow:0 20px 48px -20px rgba(2,6,23,.72), 0 0 0 1px rgba(125,211,252,.05) inset; backdrop-filter:blur(24px); -webkit-backdrop-filter:blur(24px); transform:translateY(-10px) scale(.97); opacity:0; pointer-events:none; transition:transform .22s cubic-bezier(.22,1,.36,1), opacity .18s ease; gap:10px; }
.dashboard-nav-drawer.is-open { transform:translateY(0) scale(1); opacity:1; pointer-events:auto; }
.dashboard-nav-heading { padding:3px 5px 2px; color:#8fb1cc; font-size:9px; font-weight:700; letter-spacing:.14em; }
.dashboard-nav-links { grid-template-columns:repeat(3,minmax(0,1fr)); gap:7px; }
.dashboard-nav-link.dashboard-mode-tile { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; min-height:82px; padding:8px 4px; border:1px solid transparent; border-radius:13px; background:rgba(15,31,51,.45); color:var(--muted); font-size:10px; font-weight:650; line-height:1.1; text-align:center; }
.dashboard-nav-link.dashboard-mode-tile:hover { border-color:rgba(80,213,255,.30); background:rgba(56,189,248,.10); transform:translateY(-1px); }
.dashboard-nav-link.dashboard-mode-tile.active { color:#e9f8ff; border-color:rgba(80,213,255,.55); background:linear-gradient(145deg,rgba(56,189,248,.22),rgba(14,116,144,.12)); box-shadow:0 8px 22px -16px rgba(56,189,248,.95), inset 0 1px 0 rgba(186,230,253,.18); }
.dashboard-nav-link .mode-icon { display:grid; place-items:center; width:28px; height:28px; border-radius:9px; background:rgba(56,189,248,.12); color:#6ddcff; font-size:14px; line-height:1; }
.dashboard-nav-link.dashboard-mode-tile.active .mode-icon { background:#38bdf8; color:#06283c; }
.rain-focus-chart { height:270px; }
@media(max-width:767px){.dashboard-nav-drawer { top:70px; left:14px; width:min(300px,calc(100vw - 28px)); padding:12px; border-radius:16px; }.dashboard-nav-links { gap:6px; }.dashboard-nav-link.dashboard-mode-tile { min-height:74px; font-size:9px; }.dashboard-nav-link .mode-icon { width:25px; height:25px; font-size:12px; }.rain-focus-chart { height:210px; }}

/* Final light-mode contrast pass: no dark glass colours are allowed to wash
   out navigation or rainfall data on white and system-light screens. */
body:not(.is-night) .dashboard-nav-overlay { background:rgba(15,23,42,.18); }
body:not(.is-night) .dashboard-nav-drawer { border-color:#93d8f5; background:linear-gradient(145deg,rgba(255,255,255,.98),rgba(240,249,255,.97)); box-shadow:0 24px 54px -24px rgba(15,23,42,.38),0 0 0 1px rgba(255,255,255,.9) inset; }
body:not(.is-night) .dashboard-nav-heading { color:#41647d; }
body:not(.is-night) .dashboard-nav-link.dashboard-mode-tile { border-color:#d7e2ed; background:rgba(248,250,252,.88); color:#1e3a5f; }
body:not(.is-night) .dashboard-nav-link.dashboard-mode-tile::after { color:#0f6f9e; }
body:not(.is-night) .dashboard-nav-link .mode-icon { background:#e0f2fe; color:#0369a1; }
body:not(.is-night) .dashboard-nav-link.dashboard-mode-tile:hover { border-color:#7dd3fc; background:#f0f9ff; }
body:not(.is-night) .dashboard-nav-link.dashboard-mode-tile.active { color:#062b45; border-color:#38bdf8; background:linear-gradient(135deg,#e0f2fe,#f8fdff); box-shadow:0 12px 24px -19px rgba(2,132,199,.7),inset 0 1px 0 #fff; }
body:not(.is-night) .dashboard-nav-link.dashboard-mode-tile.active .mode-icon { background:#0284c7; color:#fff; }

/* One continuous live-insights rail: data-led, not five coloured cards. */
.rain-spell-grid { position:relative; isolation:isolate; gap:0; border-color:rgba(125,211,252,.22); background:radial-gradient(360px 120px at 0% 100%,rgba(45,212,191,.09),transparent 70%),radial-gradient(300px 140px at 100% 0%,rgba(56,189,248,.11),transparent 72%),rgba(10,25,43,.16); box-shadow:inset 0 1px 0 rgba(255,255,255,.04),0 18px 34px -31px rgba(2,6,23,.8); }
.rain-spell-grid::before { content:''; position:absolute; z-index:-1; top:-50px; right:14%; width:150px; height:130px; border-radius:50%; background:rgba(56,189,248,.16); filter:blur(34px); pointer-events:none; }
.rain-spell-grid > div { padding:15px 14px; }
.rain-spell-grid > div::before { display:none; }
.rain-spell-grid > div + div { border-left-color:rgba(125,211,252,.16); }
.rain-spell-grid strong { margin-top:8px; font-size:22px; }
/* Four focused spell metrics after removing Strongest Spell. */
.rain-spell-grid { grid-template-columns:repeat(4,minmax(0,1fr)); }
body:not(.is-night).dashboard-layout-rain .rain-spell-grid { border-color:#bfdbfe; background:radial-gradient(350px 130px at 0% 100%,rgba(45,212,191,.14),transparent 72%),radial-gradient(320px 150px at 100% 0%,rgba(56,189,248,.16),transparent 70%),linear-gradient(105deg,rgba(255,255,255,.92),rgba(240,249,255,.80)); box-shadow:0 18px 34px -29px rgba(15,23,42,.40),inset 0 1px 0 rgba(255,255,255,.98); }
body:not(.is-night).dashboard-layout-rain .rain-spell-grid > div + div { border-left-color:#d7e2ed; }

/* Station Summary: rain must read as primary data even in light mode. */
body:not(.is-night) .station-summary-radar-card { box-shadow:0 18px 34px -29px rgba(15,23,42,.42); }
body:not(.is-night) .station-summary-rain-label { color:#0369a1; }
body:not(.is-night) .station-summary-rain-value { color:#0284c7; text-shadow:0 2px 12px rgba(14,165,233,.10); }
body:not(.is-night) .station-summary-rain-value small { color:#38556f; }
body:not(.is-night) .station-summary-temp-rain-divider { background:linear-gradient(to bottom,transparent,#38bdf8 18%,#38bdf8 82%,transparent); box-shadow:0 0 10px rgba(14,165,233,.22); }
body:not(.is-night) .station-summary-radar-rates { border-top-color:#d7e2ed; }
body:not(.is-night) .station-summary-radar-rates::after { background:linear-gradient(to bottom,#7dd3fc,transparent); }
body:not(.is-night) .station-summary-radar-rate-label { color:#0f766e; }
body:not(.is-night) .station-summary-radar-rate.max .station-summary-radar-rate-label { color:#6d28d9; }
body:not(.is-night) .station-summary-radar-rate-value { color:#0f766e; }
body:not(.is-night) .station-summary-radar-rate.max .station-summary-radar-rate-value { color:#6d28d9; }
body:not(.is-night) .station-summary-radar-rate-value small { color:#38556f; }

/* Rainfall hero: constrain the original dashboard card so readings never
   float in empty space. This is intentionally a compact app-style masthead. */
body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) > div:first-child { padding:18px 20px; border:1px solid rgba(125,211,252,.20); border-radius:18px; background:radial-gradient(260px 135px at 100% 0%,rgba(56,189,248,.12),transparent 72%),rgba(15,23,42,.16); box-shadow:inset 0 1px 0 rgba(255,255,255,.035); }
body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) .row-block { min-height:112px; margin:9px 0 0 !important; }
body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) .left-panel,
body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) .right-panel { align-self:stretch; }
body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) .main-val { font-size:clamp(48px,5vw,64px); }
body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) .v-line { height:104px; }
body:not(.is-night).dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) > div:first-child { border-color:#bfdbfe; background:radial-gradient(270px 140px at 100% 0%,rgba(56,189,248,.17),transparent 72%),linear-gradient(120deg,rgba(255,255,255,.92),rgba(240,249,255,.74)); box-shadow:0 16px 32px -28px rgba(15,23,42,.42),inset 0 1px 0 rgba(255,255,255,.96); }
body:not(.is-night).dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) .v-line { background:linear-gradient(to bottom,transparent,#38bdf8 14%,#38bdf8 86%,transparent); opacity:.55; }

/* Let rainfall breathe as page content, not as a separate card. The glow is
   atmospheric only; its edges are intentionally invisible. */
body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) > div:first-child { position:relative; padding:18px 4px; border:0; border-radius:0; background:transparent; box-shadow:none; isolation:isolate; }
body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) > div:first-child::before { content:''; position:absolute; z-index:-1; top:-42px; right:4%; width:52%; height:190px; border-radius:50%; background:radial-gradient(ellipse,rgba(56,189,248,.13),transparent 68%); filter:blur(12px); pointer-events:none; }
body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) > div:first-child > * { position:relative; z-index:1; }
body:not(.is-night).dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) > div:first-child { background:transparent; box-shadow:none; }
body:not(.is-night).dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) > div:first-child::before { background:radial-gradient(ellipse,rgba(56,189,248,.15),transparent 68%); }

@media(max-width:767px){
  body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) > div:first-child{padding:15px 2px;border-radius:0}
  body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) .row-block{min-height:94px;margin-top:7px!important}
  body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) .main-val{font-size:clamp(42px,12vw,55px)}
  body.dashboard-layout-rain #page-dashboard .grid-system > .card:nth-child(3) .v-line{height:88px}
  .rain-focus-totals{grid-template-columns:repeat(6,minmax(0,1fr))}
  .rain-focus-totals>div:nth-child(1),.rain-focus-totals>div:nth-child(2){grid-column:span 3}
  .rain-focus-totals>div:nth-child(3),.rain-focus-totals>div:nth-child(4),.rain-focus-totals>div:nth-child(5){grid-column:span 2}
  .rain-spell-grid > div{padding:14px 12px}.rain-spell-grid > div + div{border-left-color:rgba(125,211,252,.16)}body:not(.is-night).dashboard-layout-rain .rain-spell-grid > div + div{border-left-color:#d7e2ed}
}

@media(max-width:767px){
  .rain-spell-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .rain-spell-grid > div:nth-child(3),.rain-spell-grid > div:nth-child(4){border-top:1px solid rgba(125,211,252,.15)}
  .rain-spell-grid > div:nth-child(3){border-left:0}
  body:not(.is-night).dashboard-layout-rain .rain-spell-grid > div:nth-child(3),body:not(.is-night).dashboard-layout-rain .rain-spell-grid > div:nth-child(4){border-top-color:#cbd5e1}
}

/* Mobile only: a balanced 2 + 3 rainfall-metric grid with laser dividers. */
@media(max-width:767px){
  body.dashboard-layout-rain .rain-focus-totals{
    display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:0;
    margin-top:17px; border-top:1px solid rgba(125,211,252,.22); border-bottom:1px solid rgba(125,211,252,.22);
  }
  body.dashboard-layout-rain .rain-focus-totals>div{
    min-width:0; padding:12px 12px; border:0; border-radius:0; background:transparent; box-shadow:none;
  }
  body.dashboard-layout-rain .rain-focus-totals>div:nth-child(1),
  body.dashboard-layout-rain .rain-focus-totals>div:nth-child(2){grid-column:span 3}
  body.dashboard-layout-rain .rain-focus-totals>div:nth-child(3),
  body.dashboard-layout-rain .rain-focus-totals>div:nth-child(4),
  body.dashboard-layout-rain .rain-focus-totals>div:nth-child(5){grid-column:span 2; border-top:1px solid rgba(125,211,252,.18)}
  body.dashboard-layout-rain .rain-focus-totals>div:nth-child(2),
  body.dashboard-layout-rain .rain-focus-totals>div:nth-child(4),
  body.dashboard-layout-rain .rain-focus-totals>div:nth-child(5){border-left:1px solid rgba(125,211,252,.18)}
  body:not(.is-night).dashboard-layout-rain .rain-focus-totals{border-color:#cbd5e1}
  body:not(.is-night).dashboard-layout-rain .rain-focus-totals>div:nth-child(3),
  body:not(.is-night).dashboard-layout-rain .rain-focus-totals>div:nth-child(4),
  body:not(.is-night).dashboard-layout-rain .rain-focus-totals>div:nth-child(5){border-top-color:#cbd5e1}
  body:not(.is-night).dashboard-layout-rain .rain-focus-totals>div:nth-child(2),
  body:not(.is-night).dashboard-layout-rain .rain-focus-totals>div:nth-child(4),
  body:not(.is-night).dashboard-layout-rain .rain-focus-totals>div:nth-child(5){border-left-color:#cbd5e1}
}

/* iOS-safe floating menu and a compact vertical mode list. */
.dashboard-nav-links { grid-template-columns:1fr; gap:6px; }
.dashboard-nav-link.dashboard-mode-tile { min-height:54px; flex-direction:row; justify-content:flex-start; gap:11px; padding:8px 10px; border-radius:12px; font-size:12px; text-align:left; }
.dashboard-nav-link.dashboard-mode-tile::after { content:'›'; margin-left:auto; color:#6d8ca5; font-size:18px; font-weight:400; }
.dashboard-nav-link .mode-icon { flex:0 0 auto; width:30px; height:30px; }
@media(max-width:767px){
    body { padding-top:calc(30px + env(safe-area-inset-top, 0px)); }
    .dashboard-nav-drawer { top:calc(82px + env(safe-area-inset-top, 0px)); width:min(292px,calc(100vw - 28px)); padding:12px; }
    .dashboard-nav-links { gap:5px; }
    .dashboard-nav-link.dashboard-mode-tile { min-height:50px; padding:7px 9px; font-size:12px; }
    .dashboard-nav-link .mode-icon { width:28px; height:28px; }
}

/* ================================================================
   STATION SUMMARY — MIDNIGHT BASIN RADAR (STRICTLY SCOPED)
   ================================================================ */
body.station-summary-active {
    --bg: #F6FAF8 !important;
    background: #F6FAF8 !important;
    color: #181D1C !important;
    font-family: 'Instrument Sans', sans-serif !important;
}
body.is-night.station-summary-active {
    --bg: #101413 !important;
    background: #101413 !important;
    color: #DFE3E1 !important;
}
body.station-summary-active .container {
    max-width: 1340px !important;
    padding: 0 !important;
}
body.station-summary-active #page-station-summary {
    width: 100%;
    max-width: 1340px;
    margin: 0 auto;
}
body.station-summary-active .header {
    display: flex !important;
    align-items: center !important;
    justify-content: flex-start !important;
    flex-wrap: wrap !important;
    gap: 14px !important;
    padding-bottom: 16px !important;
    margin-bottom: 20px !important;
    border-bottom: 1px solid #BFC9BF !important;
}
body.is-night.station-summary-active .header {
    border-bottom-color: #3F4941 !important;
}
body.station-summary-active .header-actions {
    display: flex !important;
    align-items: center !important;
    gap: 10px !important;
    flex-shrink: 0 !important;
}
body.station-summary-active .status-bar {
    display: none !important;
}
body.station-summary-active .theme-toggle {
    background: #F0F4F2 !important;
    border: 1px solid #BFC9BF !important;
    box-shadow: none !important;
    backdrop-filter: none !important;
}
body.is-night.station-summary-active .theme-toggle {
    background: #181D1C !important;
    border-color: #3F4941 !important;
}
body.station-summary-active .theme-btn {
    color: #3F4941 !important;
}
body.is-night.station-summary-active .theme-btn {
    color: #BFC9BF !important;
}
body.station-summary-active .theme-btn.active {
    background: #005230 !important;
    color: #FFFFFF !important;
}
body.is-night.station-summary-active .theme-btn.active {
    background: #86D8A5 !important;
    color: #00391F !important;
}
body.station-summary-active .dashboard-nav-toggle {
    border-radius: 12px !important;
    background: #FFFFFF !important;
    border: 1px solid #BFC9BF !important;
    color: #181D1C !important;
    flex-shrink: 0 !important;
}
body.is-night.station-summary-active .dashboard-nav-toggle {
    background: #0A0F0E !important;
    border-color: #3F4941 !important;
    color: #DFE3E1 !important;
}
body.station-summary-active .station-summary-page-title {
    flex: 1 1 auto !important;
    display: flex !important;
    align-items: center !important;
    justify-content: flex-start !important;
    gap: 12px !important;
    text-align: left !important;
    font-family: 'Plus Jakarta Sans', sans-serif !important;
    font-size: 24px !important;
    font-weight: 700 !important;
    letter-spacing: -0.4px !important;
    color: #181D1C !important;
}
body.is-night.station-summary-active .station-summary-page-title {
    color: #DFE3E1 !important;
}
body.station-summary-active #stationSummaryTitle {
    margin-right: 0 !important;
    text-align: left !important;
    white-space: nowrap !important;
}
body.station-summary-active .station-summary-mode-switch {
    display: inline-flex !important;
    padding: 4px !important;
    border-radius: 9999px !important;
    background: #F0F4F2 !important;
    border: 1px solid #BFC9BF !important;
    box-shadow: none !important;
    flex-shrink: 0 !important;
}
body.is-night.station-summary-active .station-summary-mode-switch {
    background: #181D1C !important;
    border-color: #3F4941 !important;
}
body.station-summary-active .station-summary-mode-button {
    min-height: 30px !important;
    padding: 0 14px !important;
    font-family: 'Instrument Sans', sans-serif !important;
    font-size: 12px !important;
    font-weight: 600 !important;
    color: #3F4941 !important;
}
body.is-night.station-summary-active .station-summary-mode-button {
    color: #BFC9BF !important;
}
body.station-summary-active .station-summary-mode-button.is-active {
    background: #005230 !important;
    color: #FFFFFF !important;
    box-shadow: none !important;
}
body.is-night.station-summary-active .station-summary-mode-button.is-active {
    background: #86D8A5 !important;
    color: #00391F !important;
}
body.station-summary-active .station-summary-mode-mobile-toggle {
    display: none !important;
}
body.station-summary-active .station-summary-network-note {
    background: #C9EBD2 !important;
    color: #00391F !important;
    border-radius: 16px !important;
    padding: 12px 16px !important;
    margin-bottom: 16px !important;
    font-family: 'Instrument Sans', sans-serif !important;
    font-size: 13px !important;
    font-weight: 600 !important;
}
body.is-night.station-summary-active .station-summary-network-note {
    background: #193625 !important;
    color: #98EAB7 !important;
}
body.station-summary-active .station-summary-network-note strong {
    color: #0369A1 !important;
    font-weight: 700 !important;
}
body.is-night.station-summary-active .station-summary-network-note strong {
    color: #38BDF8 !important;
}

/* Split Basin Radar Layout: 5 cols Spatial Map + 7 cols 2x3 Station Cards */
body.station-summary-active .ss-basin-layout {
    display: grid !important;
    grid-template-columns: minmax(0, 5fr) minmax(0, 7fr) !important;
    gap: 16px !important;
    align-items: stretch !important;
}
body.station-summary-active .ss-map-panel {
    background: #FFFFFF !important;
    border: 1px solid #BFC9BF !important;
    border-radius: 20px !important;
    padding: 20px !important;
    display: flex !important;
    flex-direction: column !important;
    justify-content: space-between !important;
    gap: 12px !important;
    box-shadow: 0 2px 12px -4px rgba(24, 29, 28, 0.06) !important;
}
body.is-night.station-summary-active .ss-map-panel {
    background: #0A0F0E !important;
    border-color: #3F4941 !important;
    box-shadow: none !important;
}
body.station-summary-active .ss-map-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: 'Instrument Sans', sans-serif;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.6px;
    text-transform: uppercase;
    color: #3F4941;
}
body.is-night.station-summary-active .ss-map-head {
    color: #BFC9BF;
}
body.station-summary-active .ss-map-coords {
    font-family: 'Red Hat Mono', monospace;
    font-size: 11px;
    font-weight: 600;
    color: #005230;
}
body.is-night.station-summary-active .ss-map-coords {
    color: #86D8A5;
}
body.station-summary-active .ss-map-canvas {
    border-radius: 14px;
    background: #F0F4F2;
    border: 1px solid #DBE5DB;
    padding: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 1;
}
body.is-night.station-summary-active .ss-map-canvas {
    background: #141918;
    border-color: #262B2A;
}
body.station-summary-active .ss-map-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 12px;
    color: #3F4941;
}
body.is-night.station-summary-active .ss-map-foot {
    color: #BFC9BF;
}
body.station-summary-active .ss-map-spread {
    font-family: 'Red Hat Mono', monospace;
    font-size: 12px;
    font-weight: 600;
    color: #D97707;
}
body.is-night.station-summary-active .ss-map-spread {
    color: #FFB77D;
}
body.station-summary-active .ss-svg-node {
    cursor: pointer;
    transition: opacity 120ms ease-out;
}
body.station-summary-active .ss-svg-node:hover {
    opacity: 0.85;
}

/* Weather-field treatment: a calm geographic canvas with data-rich beacons. */
body.station-summary-active .ss-map-canvas {
    position: relative;
    overflow: hidden;
    background:
        radial-gradient(circle at 78% 18%, rgba(14, 165, 233, 0.10), transparent 29%),
        linear-gradient(145deg, #F7FAF8, #EEF5F1) !important;
}
body.is-night.station-summary-active .ss-map-canvas {
    background:
        radial-gradient(circle at 78% 18%, rgba(56, 189, 248, 0.10), transparent 30%),
        linear-gradient(145deg, #101716, #0B100F) !important;
}
body.station-summary-active .ss-map-canvas::after {
    content: '';
    position: absolute;
    inset: 10px;
    pointer-events: none;
    border: 1px solid rgba(0, 82, 48, 0.08);
    border-radius: 10px;
}
body.is-night.station-summary-active .ss-map-canvas::after { border-color: rgba(134, 216, 165, 0.10); }
body.station-summary-active .ss-map-key {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    color: #53645B;
    font-family: 'Red Hat Mono', monospace;
    font-size: 10px;
    font-weight: 600;
}
body.is-night.station-summary-active .ss-map-key { color: #AAB8AF; }
body.station-summary-active .ss-map-key i {
    display: inline-block;
    width: 8px;
    height: 8px;
    border: 2px solid #0284C7;
    border-radius: 50%;
    box-shadow: inset 0 0 0 2px #F59E0B;
}
body.is-night.station-summary-active .ss-map-key i { border-color: #38BDF8; box-shadow: inset 0 0 0 2px #FBBF24; }
body.station-summary-active .ss-svg-node { filter: drop-shadow(0 3px 4px rgba(15, 23, 42, 0.10)); }
body.is-night.station-summary-active .ss-svg-node { filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.42)); }

/* 2x3 Ultra-Modern Bento Station Cards */
body.station-summary-active #stationSummaryGrid {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    grid-template-rows: none !important;
    min-height: 0 !important;
    gap: 12px !important;
    align-items: stretch !important;
}
body.station-summary-active .station-summary-radar-card {
    background: #FFFFFF !important;
    border: 1px solid #BFC9BF !important;
    border-radius: 20px !important;
    padding: 16px 18px !important;
    box-shadow: 0 2px 10px -4px rgba(24, 29, 28, 0.06) !important;
    min-height: 0 !important;
    display: flex !important;
    flex-direction: column !important;
    justify-content: space-between !important;
    gap: 14px !important;
    transition: background 120ms ease-out, border-color 120ms ease-out, transform 120ms ease-out !important;
}
body.station-summary-active .station-summary-radar-card:hover {
    background: #F0F4F2 !important;
    transform: translateY(-1px);
}
body.is-night.station-summary-active .station-summary-radar-card {
    background: linear-gradient(180deg, #121817 0%, #0A0F0E 100%) !important;
    border-color: #2B332E !important;
    box-shadow: 0 6px 20px -10px rgba(0, 0, 0, 0.65) !important;
}
body.is-night.station-summary-active .station-summary-radar-card:hover {
    background: #181D1C !important;
    border-color: #3F4941 !important;
}
body.station-summary-active .station-summary-radar-card.is-rain-leader,
body.station-summary-active .station-summary-radar-card.is-raining {
    border-color: #0369A1 !important;
    box-shadow: 0 0 0 1px rgba(3, 105, 161, 0.15) !important;
}
body.is-night.station-summary-active .station-summary-radar-card.is-rain-leader,
body.is-night.station-summary-active .station-summary-radar-card.is-raining {
    border-color: #38BDF8 !important;
    box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.18), 0 8px 24px -12px rgba(56, 189, 248, 0.25) !important;
}
body.station-summary-active .station-summary-radar-card:last-child:nth-child(odd) {
    grid-column: auto !important;
}
body.station-summary-active .station-summary-radar-header {
    display: flex !important;
    align-items: center !important;
    justify-content: space-between !important;
    gap: 8px !important;
}
body.station-summary-active .station-summary-radar-name {
    font-family: 'Plus Jakarta Sans', sans-serif !important;
    font-size: 15px !important;
    font-weight: 600 !important;
    letter-spacing: -0.1px !important;
    color: #181D1C !important;
}
body.is-night.station-summary-active .station-summary-radar-name {
    color: #DFE3E1 !important;
}
body.station-summary-active .station-summary-radar-name::before {
    width: 9px !important;
    height: 9px !important;
    box-shadow: none !important;
}
body.station-summary-active .station-summary-radar-live {
    display: inline-flex !important;
    align-items: center !important;
    gap: 5px !important;
    padding: 3px 10px !important;
    border-radius: 9999px !important;
    background: #F0F4F2 !important;
    color: #005230 !important;
    font-family: 'Red Hat Mono', monospace !important;
    font-size: 11px !important;
    font-weight: 600 !important;
    letter-spacing: 0.2px !important;
}
body.is-night.station-summary-active .station-summary-radar-live {
    background: #181D1C !important;
    color: #86D8A5 !important;
}
body.station-summary-active .station-summary-radar-card.is-raining .station-summary-radar-live,
body.station-summary-active .station-summary-radar-card.is-rain-leader .station-summary-radar-live {
    background: #C9EBD2 !important;
    color: #0369A1 !important;
}
body.is-night.station-summary-active .station-summary-radar-card.is-raining .station-summary-radar-live,
body.is-night.station-summary-active .station-summary-radar-card.is-rain-leader .station-summary-radar-live {
    background: #193625 !important;
    color: #38BDF8 !important;
}
body.station-summary-active .station-summary-radar-live::before {
    width: 6px !important;
    height: 6px !important;
    margin-right: 0 !important;
    box-shadow: none !important;
    background: currentColor !important;
}
body.station-summary-active .station-summary-radar-main {
    display: grid !important;
    grid-template-columns: 1fr 1fr !important;
    gap: 10px !important;
    min-height: 0 !important;
    margin: 0 !important;
    align-items: end !important;
}
body.station-summary-active .station-summary-temp-rain-divider {
    display: none !important;
}
body.station-summary-active .station-summary-temp-label {
    font-family: 'Instrument Sans', sans-serif !important;
    font-size: 10px !important;
    font-weight: 600 !important;
    letter-spacing: 0.6px !important;
    color: #3F4941 !important;
}
body.is-night.station-summary-active .station-summary-temp-label {
    color: #89938A !important;
}
body.station-summary-active .station-summary-temp-value {
    font-family: 'Plus Jakarta Sans', sans-serif !important;
    font-size: 28px !important;
    font-weight: 700 !important;
    letter-spacing: -0.6px !important;
    line-height: 1.05 !important;
    font-variant-numeric: tabular-nums !important;
    color: #181D1C !important;
    margin-top: 3px !important;
}
body.is-night.station-summary-active .station-summary-temp-value {
    color: #DFE3E1 !important;
}
body.station-summary-active .station-summary-temp-value small {
    font-size: 16px !important;
    font-weight: 600 !important;
    color: #3F4941 !important;
}
body.is-night.station-summary-active .station-summary-temp-value small {
    color: #BFC9BF !important;
}
body.station-summary-active .station-summary-rain-core {
    width: 100% !important;
    height: auto !important;
    justify-self: stretch !important;
    display: flex !important;
    flex-direction: column !important;
    justify-content: flex-end !important;
    align-items: flex-start !important;
    gap: 3px !important;
    padding: 0 !important;
    border-radius: 0 !important;
    background: transparent !important;
    box-shadow: none !important;
}
body.station-summary-active .station-summary-rain-core::before,
body.station-summary-active .station-summary-rain-core::after {
    display: none !important;
}
body.station-summary-active .station-summary-rain-label {
    position: static !important;
    font-family: 'Instrument Sans', sans-serif !important;
    font-size: 10px !important;
    font-weight: 600 !important;
    letter-spacing: 0.6px !important;
    color: #0369A1 !important;
}
body.is-night.station-summary-active .station-summary-rain-label {
    color: #38BDF8 !important;
}
body.station-summary-active .station-summary-rain-value {
    position: static !important;
    margin: 0 !important;
    font-family: 'Red Hat Mono', monospace !important;
    font-size: 22px !important;
    font-weight: 600 !important;
    letter-spacing: -0.3px !important;
    font-variant-numeric: tabular-nums !important;
    color: #0369A1 !important;
    text-shadow: none !important;
}
body.is-night.station-summary-active .station-summary-rain-value {
    color: #38BDF8 !important;
}
body.station-summary-active .station-summary-rain-value small {
    display: inline !important;
    margin-left: 3px !important;
    font-size: 13px !important;
    font-weight: 500 !important;
    color: #0369A1 !important;
}
body.is-night.station-summary-active .station-summary-rain-value small {
    color: #38BDF8 !important;
}
body.station-summary-active .station-summary-rain-state {
    display: none !important;
}
body.station-summary-active .station-summary-radar-rates {
    display: grid !important;
    grid-template-columns: 1fr 1fr !important;
    gap: 12px !important;
    padding-top: 12px !important;
    margin-top: 2px !important;
    border-top: 1px solid #E3EAE5 !important;
}
body.is-night.station-summary-active .station-summary-radar-rates {
    border-top-color: #222926 !important;
}
body.station-summary-active .station-summary-radar-rates::after {
    display: none !important;
}
body.station-summary-active .station-summary-radar-rate,
body.station-summary-active .station-summary-radar-rate.max {
    grid-column: auto !important;
    background: transparent !important;
    border: none !important;
    border-radius: 0 !important;
    padding: 0 !important;
}
body.is-night.station-summary-active .station-summary-radar-rate,
body.is-night.station-summary-active .station-summary-radar-rate.max {
    background: transparent !important;
    border: none !important;
}
body.station-summary-active .station-summary-radar-rate-label,
body.station-summary-active .station-summary-radar-rate.max .station-summary-radar-rate-label {
    font-family: 'Instrument Sans', sans-serif !important;
    font-size: 10px !important;
    font-weight: 600 !important;
    letter-spacing: 0.6px !important;
    color: #5E6B64 !important;
}
body.is-night.station-summary-active .station-summary-radar-rate-label,
body.is-night.station-summary-active .station-summary-radar-rate.max .station-summary-radar-rate-label {
    color: #89938A !important;
}
body.station-summary-active .station-summary-radar-rate-value,
body.station-summary-active .station-summary-radar-rate.max .station-summary-radar-rate-value {
    font-family: 'Plus Jakarta Sans', sans-serif !important;
    font-size: 16px !important;
    font-weight: 700 !important;
    letter-spacing: -0.2px !important;
    font-variant-numeric: tabular-nums !important;
    color: #181D1C !important;
    margin-top: 3px !important;
}
body.is-night.station-summary-active .station-summary-radar-rate-value,
body.is-night.station-summary-active .station-summary-radar-rate.max .station-summary-radar-rate-value {
    color: #DFE3E1 !important;
}
body.station-summary-active .station-summary-radar-card.is-raining .station-summary-radar-rate:not(.max) .station-summary-radar-rate-value {
    color: #0369A1 !important;
}
body.is-night.station-summary-active .station-summary-radar-card.is-raining .station-summary-radar-rate:not(.max) .station-summary-radar-rate-value {
    color: #38BDF8 !important;
}
body.station-summary-active .station-summary-radar-rate-value small,
body.station-summary-active .station-summary-radar-rate.max .station-summary-radar-rate-value small {
    font-size: 11px !important;
    font-weight: 500 !important;
    color: #5E6B64 !important;
}
body.is-night.station-summary-active .station-summary-radar-rate-value small,
body.is-night.station-summary-active .station-summary-radar-rate.max .station-summary-radar-rate-value small {
    color: #89938A !important;
}
@media screen and (max-width: 1023px) {
    body.station-summary-active .ss-basin-layout {
        grid-template-columns: 1fr !important;
    }
    body.station-summary-active #stationSummaryGrid {
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    }
}
@media screen and (max-width: 767px) {
    body.station-summary-active .header {
        flex-wrap: nowrap !important;
        gap: 6px !important;
        margin-bottom: 14px !important;
        padding-bottom: 12px !important;
    }
    body.station-summary-active .dashboard-nav-toggle {
        width: 34px !important;
        height: 34px !important;
        border-radius: 10px !important;
    }
    body.station-summary-active .theme-toggle {
        padding: 2px !important;
        gap: 2px !important;
    }
    body.station-summary-active .theme-btn {
        padding: 3px 5px !important;
        font-size: 9px !important;
    }
    body.station-summary-active .station-summary-page-title {
        font-size: 13px !important;
        gap: 6px !important;
        min-width: 0 !important;
    }
    body.station-summary-active .station-summary-mode-switch {
        padding: 2px !important;
    }
    body.station-summary-active .station-summary-mode-button {
        min-height: 22px !important;
        padding: 0 6px !important;
        font-size: 10px !important;
    }
    body.station-summary-active .ss-map-panel {
        padding: 14px !important;
    }
    body.station-summary-active #stationSummaryGrid {
        grid-template-columns: 1fr !important;
        gap: 10px !important;
    }
    body.station-summary-active .station-summary-radar-card {
        padding: 16px !important;
    }
    body.station-summary-active .station-summary-temp-value {
        font-size: 26px !important;
    }
}
</style>
</head>
<body>
<div id="pwa-install-banner" hidden>
    <div id="pwa-install-text"></div>
    <button id="pwa-install-button" type="button">Install</button>
    <button id="pwa-install-close" type="button" aria-label="Close">×</button>
</div>
<div class="dashboard-nav-overlay" id="dashboardNavOverlay" onclick="closeDashboardNav()"></div>
<aside class="dashboard-nav-drawer" id="dashboardNavDrawer" aria-label="Application navigation" aria-hidden="true">
    <div class="dashboard-nav-heading">Dashboard mode</div>
    <div class="dashboard-nav-links">
        <button class="dashboard-nav-link dashboard-mode-tile" data-mode="classic" type="button" onclick="setDashboardLayout('classic')"><span class="mode-icon">▦</span><span>Classic</span></button>
        <button class="dashboard-nav-link dashboard-mode-tile" data-mode="rain" type="button" onclick="setDashboardLayout('rain')"><span class="mode-icon">☔</span><span>Rain Focus</span></button>
        <button class="dashboard-nav-link dashboard-mode-tile" data-mode="summary" type="button" onclick="navigateDashboardNav('summary')"><span class="mode-icon">◫</span><span>Station Summary</span></button>
    </div>
</aside>
<div class="container">
    <div class="header">
        <div class="dashboard-nav-host">
            <button class="dashboard-nav-toggle" id="dashboardNavToggle" type="button" aria-label="Open navigation" aria-controls="dashboardNavDrawer" aria-expanded="false" onclick="toggleDashboardNav()">
                <svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
            </button>
        </div>
        <div class="station-summary-page-title">
            <span id="stationSummaryTitle">Station Summary</span>
            <span class="station-summary-mode-switch" role="group" aria-label="Station Summary rainfall format">
                <button class="station-summary-mode-button" id="stationSummary24h" type="button" onclick="setStationSummaryRainMode('24h')">24H</button>
                <button class="station-summary-mode-button" id="stationSummaryImd" type="button" onclick="setStationSummaryRainMode('imd')">8:30–8:30</button>
            </span>
            <button class="station-summary-mode-mobile-toggle" id="stationSummaryMobileToggle" type="button" onclick="toggleStationSummaryRainMode()" aria-label="Switch rainfall format" title="Switch rainfall format">↔</button>
        </div>
        <div class="station-picker" id="stationPicker">
         <button class="title-trigger" id="titleTrigger" onclick="toggleStationMenu()">
    <h1 id="station-title">KK Nagar Weather Station</h1>
    <span class="pin-toggle">📍</span>
</button>


            <div class="station-menu" id="stationMenu">
                <div class="menu-eyebrow">Switch station</div>
                <div class="station-menu-item active" id="opt-kknagar" onclick="switchStation('kknagar')">
                    <span class="pin">📍</span><span>KK Nagar</span><span class="check">✓</span>
                </div>
                <div class="station-menu-item" id="opt-neelangarai" onclick="switchStation('neelangarai')">
                    <span class="pin">📍</span><span>Neelangarai</span><span class="check">✓</span>
                </div>
                <div class="station-menu-item" id="opt-ayyapakkam" onclick="switchStation('ayyapakkam')">
                    <span class="pin">📍</span><span>Ayyapakkam</span><span class="check">✓</span>
                </div>
                <div class="station-menu-item" id="opt-sanatorium" onclick="switchStation('sanatorium')">
                    <span class="pin">📍</span><span>Sanatorium</span><span class="check">✓</span>
                </div>
                <div class="station-menu-item" id="opt-annanagar" onclick="switchStation('annanagar')">
                    <span class="pin">📍</span><span>Madras - Monsoon ANW</span><span class="check">✓</span>
                </div>
                <div class="station-menu-item" id="opt-chromepet" onclick="switchStation('chromepet')">
                    <span class="pin">📍</span><span>Chromepet</span><span class="check">✓</span>
                </div>
            </div>
        </div>

        <div class="header-actions">
            <div class="status-bar"><div class="live-dot"></div><div class="timestamp"><span id="ts">--:--:--</span></div></div>
            <div class="theme-toggle" id="themeToggle">
                <div class="theme-btn" id="btn-light">LIGHT</div>
                <div class="theme-btn" id="btn-dark">DARK</div>
                <div class="theme-btn active" id="btn-auto">AUTO</div>
            </div>
        </div>
    </div>

    <div class="nav-tabs">
        <button onclick="showPage('dashboard')" id="tab-dash" class="tab-btn active">Live Dashboard</button>
        <button onclick="showPage('summary')" id="tab-sum" class="tab-btn">Monthly Summary</button>
        <button onclick="showPage('historical')" id="tab-hist" class="tab-btn">Historical Data</button>
    </div>


        <div id="page-dashboard">
            <div class="grid-system">
                
                <div class="card">
                    <div>
                        <div class="label">Temperature</div>
                        <div class="row-block">
                            <div class="left-panel">
                                <div class="main-val"><span id="t">0.0</span><span class="unit">°C</span></div>
                                <div id="tTrendBox" class="sub-pill">--</div>
                            </div>
                            
                            <div class="v-line"></div>
                            <div class="right-panel" style="gap:10px;">
    <div style="display:flex; flex-direction:column; gap:1px;">
        <div style="display:flex; align-items:center; gap:5px;">
            <div style="width:6px; height:6px; border-radius:50%; background:#ef4444; flex-shrink:0;"></div>
            <span style="font-size:9px; font-weight:900; letter-spacing:1.5px; color:#ef4444;">MAX</span>
        </div>
        <span id="mx" style="font-size:22px; font-weight:800; color:#ef4444; line-height:1.1; font-variant-numeric:tabular-nums;">--</span>
    </div>
    <div style="height:1px; width:100%; background:var(--line);"></div>
    <div style="display:flex; flex-direction:column; gap:1px;">
        <div style="display:flex; align-items:center; gap:5px;">
            <div style="width:6px; height:6px; border-radius:50%; background:#0ea5e9; flex-shrink:0;"></div>
            <span style="font-size:9px; font-weight:900; letter-spacing:1.5px; color:#0ea5e9;">MIN</span>
        </div>
        <span id="mn" style="font-size:22px; font-weight:800; color:#0ea5e9; line-height:1.1; font-variant-numeric:tabular-nums;">--</span>
    </div>
</div>


                            

                        </div>
                    </div>
                    
                    <div class="mod-divider"></div>
                    
                    <div class="modular-inline-stack">
                        <div class="modular-cell">
                            <span class="cell-lbl">Feels Like</span>
                            <span id="rf" class="cell-val" style="color: #f97316;">--</span>
                        </div>
                        <div class="modular-cell">
                            <span class="cell-lbl">Humidity</span>
                            <span id="h_val" class="cell-val">--</span>
                        </div>
                        <div class="modular-cell">
                            <span class="cell-lbl">Dew Point</span>
                            <span id="d_val" class="cell-val">--</span>
                        </div>
                    </div>
                </div>

                <div class="card">
                    <canvas id="windCanvas"></canvas>
                    <div>
                        <div class="label">Wind Vector</div>
                        <div class="row-block">
                            <div class="left-panel">
                                <div class="main-val"><span id="w">0.0</span><span class="unit">km/h</span><span id="wd_bracket" style="font-size:13px; font-weight:700; color:var(--muted); margin-left:8px; letter-spacing:0;">(--)</span></div>

                            <div class="sub-pill">Gusting to:<span id="wg">--</span></div>
                        </div>
                        
                        <div class="v-line"></div>
                        
                        <div class="right-panel" style="align-items: center; padding-left:0; flex: 0.9;">
                            <div class="compass-container">
                                <div class="compass-ui">
                                    <span class="cardinal-pt pt-n">N</span>
                                    <span class="cardinal-pt pt-s">S</span>
                                    <span class="cardinal-pt pt-e">E</span>
                                    <span class="cardinal-pt pt-w">W</span>
                                    <div id="needle"></div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                
                <div class="mod-divider"></div>
                
                <div class="modular-inline-stack stack-2-col">
                    <div class="modular-cell">
                        <span class="cell-lbl">Sustained Max</span>
                        <span id="mw" class="cell-val">--</span>
                    </div>
                    <div class="modular-cell">
                        <span class="cell-lbl">Peak Gust</span>
                        <span id="mg" class="cell-val">--</span>
                    </div>
                </div>
            </div>

                <div class="card">
                    <div>
                        <div class="label rain-head">
                            <span>Rainfall (<span id="r_window">24H</span>)</span><button type="button" class="rain-swap-btn" onclick="toggleRainMode()" aria-label="Switch rainfall window"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h14"/><path d="M14 4l4 4-4 4"/><path d="M20 16H6"/><path d="M10 12l-4 4 4 4"/></svg></button>
                        </div>
                        <div id="r_imd_box" class="rain-imd-box" style="display:none;">
                            <div id="r_imd_since"></div>
                            <div id="r_imd_list" class="rain-imd-list"></div>
                        </div>
                        <div class="row-block">
                            <div class="left-panel">
                                <div class="main-val"><span id="r_tot">0.0</span><span class="unit">mm</span></div>
                            </div>
                            
                            <div class="v-line"></div>

                            <div class="right-panel" style="gap:0; width:100%;">
    <div style="display:flex; flex-direction:column; gap:2px; padding-bottom:10px; border-bottom:1px solid var(--line); width:100%;">
        <div style="display:flex; align-items:center; gap:5px;">
            <div style="width:6px; height:6px; border-radius:50%; background:#06b6d4; flex-shrink:0;"></div>
            <span style="font-size:12px; font-weight:900; letter-spacing:1.5px; color:#2563eb;">Current RR</span>
        </div>
        <div style="display:flex; align-items:baseline; gap:3px;">
            <span id="r_rate" style="font-size:28px; font-weight:800; color:#2563eb; line-height:1.1; font-variant-numeric:tabular-nums;">--</span>
            <span style="font-size:11px; font-weight:600; color:var(--muted);"></span>
        </div>
    </div>
    <div style="display:flex; flex-direction:column; gap:2px; padding-top:10px; width:100%;">
        <div style="display:flex; align-items:center; gap:5px;">
            <div style="width:6px; height:6px; border-radius:50%; background:#7c3aed; flex-shrink:0;"></div>
            <span style="font-size:12px; font-weight:900; letter-spacing:1.5px; color:#7c3aed;">Max RR</span>
        </div>
        <div style="display:flex; align-items:baseline; gap:3px;">
            <span id="mr" style="font-size:28px; font-weight:800; color:#7c3aed; line-height:1.1; font-variant-numeric:tabular-nums;">--</span>
            <span style="font-size:11px; font-weight:600; color:var(--muted);"></span>
        </div>
    </div>
</div>
                  
                        </div>
                    </div>
                    
                    <div class="mod-divider"></div>
                    
                    <div class="modular-inline-stack">
                        <div class="modular-cell">
                            <span class="cell-lbl">Monthly</span>
                            <span id="r_month" class="cell-val">--</span>
                        </div>
                        <div class="modular-cell">
                            <span class="cell-lbl" id="r_season_label">SWM</span>
                            <span id="r_swm" class="cell-val">--</span>
                        </div>
                        <div class="modular-cell">
                            <span class="cell-lbl">Yearly</span>
                            <span id="r_year" class="cell-val">--</span>
                        </div>
                    </div>

                    <section id="rainFocusPanel" class="rain-focus-panel" aria-label="Rainfall observatory">
                        <div class="rain-focus-top"><div><span class="rain-focus-kicker">Rain intensity</span><strong id="rainFocusState" class="rain-focus-state">Dry conditions</strong></div></div>
                        <div class="rain-bands"><span data-band="light">Light<b>0–10 mm/h</b></span><span data-band="moderate">Moderate<b>10–40 mm/h</b></span><span data-band="heavy">Heavy<b>40–80 mm/h</b></span><span data-band="very-heavy">Very heavy<b>80–120 mm/h</b></span><span data-band="extreme">Extreme<b>120+ mm/h</b></span></div>
                        <div class="rain-focus-totals"><div><span>Last 1 hour</span><strong id="rfLastHour">—</strong><small> mm</small></div><div><span>Highest 1 hour</span><strong id="rfPeakHour">—</strong><small> mm</small></div><div><span>Monthly</span><strong id="rfMonth">—</strong><small> mm</small></div><div><span id="rfSeasonLabel">Season</span><strong id="rfSeason">—</strong><small> mm</small></div><div><span>Yearly</span><strong id="rfYear">—</strong><small> mm</small></div></div>
                        <div class="rain-spell-insights" aria-label="Rain day insights"><h3>Rain day insights</h3><div class="rain-spell-grid"><div><span>No of Rainy days this month</span><strong id="rfRainyDays">—</strong></div><div><span>Spells today</span><strong id="rfSpellCount">—</strong></div><div><span>Current spell</span><strong id="rfCurrentSpell">—</strong></div><div><span>Longest spell</span><strong id="rfLongestSpell">—</strong></div></div></div>
                        <div class="rain-focus-chart-head"><span>Rain rate + accumulation</span><span>Recent readings</span></div><div class="rain-focus-chart"><canvas id="rainFocusChart"></canvas></div>
                    </section>
                </div>

                <div class="card">
    <div>
        <div class="label">Atmospheric</div>
        <div class="row-block" style="align-items:center; justify-content:space-between;">
            <div class="left-panel">
                <div class="main-val">
                    <span id="pr">--</span>
                    <span class="unit">hPa</span>
                    <span id="pIcon" style="font-size:16px; margin-left:8px; font-weight:800; line-height:1; align-self:center;"></span>
                </div>
            </div>
        </div>
    </div>
    <div class="mod-divider"></div>
    <div class="modular-inline-stack stack-2-col">
        <div class="modular-cell">
            <span class="cell-lbl">Solar Radiation</span>
            <span id="sol" class="cell-val">--</span>
        </div>
        <div class="modular-cell">
            <span class="cell-lbl">UV Index</span>
            <span id="uv" class="cell-val">--</span>
        </div>
    </div>
</div>

</div> <!-- End of .grid-system -->


            <div class="sub-tabs-section" style="margin-top: 32px;">

                <div style="display: flex; gap: 10px; margin-bottom: 20px; justify-content: center;">
                    <button onclick="switchSubView('summary')" id="btn-sub-sum" class="tab-btn active">24H Summary</button>
                    <button onclick="switchSubView('graphs')" id="btn-sub-graph" class="tab-btn">24H Graphs</button>
                </div>

                
                <div id="sub-view-summary" style="display: block; animation: fadeIn 0.4s ease;">
    <div class="pro-summary-table">
        
        <div class="pro-row">
            <div class="pro-label">
                <span style="color:#ef4444; margin-right:10px; font-size:18px;">●</span>Temp
            </div>
            <div class="pro-data-group">
                <div class="pro-data-item">
                    <span class="pro-sub">Maximum</span>
                    <span id="s-mx" class="pro-val" style="color: #ef4444;">--</span>
                </div>
                <div class="pro-divider"></div>
                <div class="pro-data-item">
                    <span class="pro-sub">Minimum</span>
                    <span id="s-mn" class="pro-val" style="color: #0ea5e9;">--</span>
                </div>
            </div>
        </div>

        <div class="pro-row">
            <div class="pro-label">
                <span style="color:#f59e0b; margin-right:10px; font-size:18px;">●</span>Wind
            </div>
            <div class="pro-data-group">
                <div class="pro-data-item">
                    <span class="pro-sub">Sustained</span>
                    <span id="s-mw" class="pro-val">--</span>
                </div>
                <div class="pro-divider"></div>
                <div class="pro-data-item">
                    <span class="pro-sub">Peak Gust</span>
                    <span id="s-mg" class="pro-val">--</span>
                </div>
            </div>
        </div>

    <div class="pro-row">
    <div class="pro-label">
        <span style="color:#3b82f6; margin-right:10px; font-size:18px;">●</span>Rainfall
    </div>
    <div class="pro-data-group">
        <div class="pro-data-item">
            <span id="s-rt" class="pro-val" style="color: #3b82f6;">--</span>
        </div>
        <div class="pro-divider" style="visibility: hidden;"></div>
        <div class="pro-data-item" style="visibility: hidden;">
            <span class="pro-val">--</span>
        </div>
    </div>
</div>

    </div>
</div>


</div>


                <div id="sub-view-graphs" style="display: none; animation: fadeIn 0.4s ease;">
                    
                    <div id="graphs-loading" style="text-align: center; padding: 40px; color: var(--muted); font-weight: 700; font-size: 14px; display: none;">
                        <span style="display: inline-block; animation: blink 1.5s infinite;">Loading 24H Graph Data from Database...</span>
                    </div>
                    
                    <div id="graphs-error" style="text-align: center; padding: 40px; color: #ef4444; font-weight: 700; font-size: 14px; display: none;">
                        Failed to load graph data.
                    </div>
                    
                    <div class="graphs-wrapper" id="graphs-wrapper-inner" style="margin-top: 0; display: none;">
                        <div class="graph-card"><div class="label" style="margin-bottom: 8px;">Temperature Trend</div><div style="flex-grow: 1; position: relative;"><canvas id="cT"></canvas></div></div>
                        <div class="graph-card"><div class="label" style="margin-bottom: 8px;">Humidity Levels</div><div style="flex-grow: 1; position: relative;"><canvas id="cH"></canvas></div></div>
                        <div class="graph-card"><div class="label" style="margin-bottom: 8px;">Wind Velocity</div><div style="flex-grow: 1; position: relative;"><canvas id="cW"></canvas></div></div>
                        <div class="graph-card"><div class="label" style="margin-bottom: 8px;">Precipitation</div><div style="flex-grow: 1; position: relative;"><canvas id="cR"></canvas></div></div>
                    </div>

                </div>
            </div>
            
        </div> 
        
        <div id="page-summary" style="display: none;">
            <div id="summary-content"></div>
        </div>

        <div id="page-historical" style="display: none;">
            <div id="historical-content"></div>
        </div>

        <div id="page-station-summary" style="display: none;">
            <div class="station-summary-shell">
                <div id="stationSummaryNetworkNote" class="station-summary-network-note" aria-live="polite"></div>
                <div class="ss-basin-layout">
                    <aside id="stationSummaryMapPanel" class="ss-map-panel" aria-label="Chennai spatial radar schematic"></aside>
                    <div class="station-summary-grid" id="stationSummaryGrid" aria-live="polite"></div>
                </div>
            </div>
        </div>

    </div>


    <script>
        let currentMode = localStorage.getItem('weatherMode') || 'auto';
        let currentStation = localStorage.getItem('weatherStation') || 'kknagar';

const stationSummaryStations = [
    { id: 'kknagar', name: 'KK Nagar' },
    { id: 'neelangarai', name: 'Neelangarai' },
    { id: 'ayyapakkam', name: 'Ayyapakkam' },
    { id: 'sanatorium', name: 'Sanatorium' },
    { id: 'annanagar', name: 'Madras - Monsoon ANW' },
    { id: 'chromepet', name: 'Chromepet' }
];
let stationSummaryUpdating = false;
let stationSummaryRainMode = localStorage.getItem('stationSummaryRainMode') || localStorage.getItem('rainMode') || '24h';
let dashboardLayout = localStorage.getItem('dashboardLayout') || 'classic';
if (dashboardLayout === 'minimal') dashboardLayout = 'classic';
let rainFocusChart = null;

function setDashboardLayout(layout) {
    dashboardLayout = ['classic','rain'].includes(layout) ? layout : 'classic';
    localStorage.setItem('dashboardLayout', dashboardLayout);
    document.body.classList.remove('dashboard-layout-classic','dashboard-layout-rain','dashboard-layout-minimal');
    document.body.classList.add('dashboard-layout-' + dashboardLayout);
    updateDashboardModePalette();
    if (isStationSummaryRoute()) { navigateDashboardNav('dashboard'); }
    else closeDashboardNav();
    if (dashboardLayout === 'rain') setTimeout(updateRainFocus, 0);
}

function updateDashboardModePalette() {
    const summaryOpen = isStationSummaryRoute();
    document.querySelectorAll('.dashboard-mode-tile').forEach(function(tile) {
        const mode = tile.dataset.mode;
        tile.classList.toggle('active', mode === 'summary' ? summaryOpen : (!summaryOpen && mode === dashboardLayout));
    });
}

function renderRainFocus(data, rain) {
    const rate = Math.max(0, Number(rain && rain.rate) || 0);
    const band = rate >= 120 ? 'extreme' : rate >= 80 ? 'very-heavy' : rate >= 40 ? 'heavy' : rate >= 10 ? 'moderate' : rate > 0 ? 'light' : '';
    const names = {light:'Light rain',moderate:'Moderate rain',heavy:'Heavy rain','very-heavy':'Very heavy rain',extreme:'Extreme rain'};
    const put = (id,v) => { const e=document.getElementById(id); if(e)e.textContent=v===null||v===undefined?'—':Number(v).toFixed(1); };
    const formatMinutes = spell => spell ? Math.max(0, Number(spell.durationMinutes) || 0) + ' min' : '—';
    const state=document.getElementById('rainFocusState'); if(state)state.textContent=names[band]||'Dry conditions';
    document.querySelectorAll('.rain-bands [data-band]').forEach(e=>e.classList.toggle('is-active',e.dataset.band===band));
    put('rfLastHour',data&&data.lastHour); put('rfPeakHour',data&&data.peakHour); put('rfMonth',rain&&rain.monthly); put('rfSeason',rain&&(rain.seasonTotal ?? rain.swm)); put('rfYear',rain&&rain.yearly);
    const insight = (id, value) => { const e=document.getElementById(id); if(e)e.textContent=value; };
    insight('rfRainyDays', data && data.rainyDaysThisMonth !== undefined ? String(data.rainyDaysThisMonth) : '—');
    insight('rfSpellCount', data && data.spellsToday !== undefined ? String(data.spellsToday) : '—');
    insight('rfCurrentSpell', formatMinutes(data && data.currentSpell));
    insight('rfLongestSpell', formatMinutes(data && data.longestSpell));
    const label=document.getElementById('rfSeasonLabel'); if(label)label.textContent=(rain&&rain.seasonLabel)||'Season';
    const series=Array.isArray(data&&data.series)?data.series:[]; const c=document.getElementById('rainFocusChart'); if(!c||typeof Chart==='undefined')return;
    if(!rainFocusChart) rainFocusChart=new Chart(c.getContext('2d'),{type:'line',data:{labels:[],datasets:[{label:'Rain rate',data:[],borderColor:'#50d5ff',backgroundColor:'rgba(80,213,255,.16)',fill:true,tension:.35,pointRadius:0,yAxisID:'rate'},{label:'Accumulated rain',data:[],borderColor:'#a78bfa',borderDash:[5,4],fill:false,tension:.25,pointRadius:0,yAxisID:'rain'}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:'#9eb5ce',boxWidth:9,font:{size:9}}}},scales:{x:{grid:{display:false},ticks:{color:'#7890a8',font:{size:8},maxTicksLimit:6}},rate:{beginAtZero:true,position:'left',grid:{color:'rgba(148,163,184,.12)'},ticks:{color:'#7890a8',font:{size:8},maxTicksLimit:4}},rain:{beginAtZero:true,position:'right',grid:{drawOnChartArea:false},ticks:{color:'#a78bfa',font:{size:8},maxTicksLimit:4}}}}});
    const rateValues=series.map(x=>x.rate); const rainValues=series.map(x=>x.rain); const rateMax=Math.max(...rateValues,0); const rainMax=Math.max(...rainValues,0);
    const chartText=document.body.classList.contains('is-night') ? '#9eb5ce' : '#475569';
    const chartGrid=document.body.classList.contains('is-night') ? 'rgba(148,163,184,.12)' : 'rgba(71,85,105,.16)';
    rainFocusChart.options.plugins.legend.labels.color=chartText;
    rainFocusChart.options.scales.x.ticks.color=chartText;
    rainFocusChart.options.scales.rate.ticks.color=chartText;
    rainFocusChart.options.scales.rate.grid.color=chartGrid;
    rainFocusChart.options.scales.rain.ticks.color=document.body.classList.contains('is-night') ? '#a78bfa' : '#6d28d9';
    rainFocusChart.options.scales.rate.suggestedMax=rateMax>0 ? Math.ceil(rateMax*1.22*10)/10 : 1;
    rainFocusChart.options.scales.rain.suggestedMax=rainMax>0 ? Math.ceil(rainMax*1.12*10)/10 : 1;
    rainFocusChart.data.labels=series.map(x=>new Date(x.time).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Kolkata'})); rainFocusChart.data.datasets[0].data=rateValues; rainFocusChart.data.datasets[1].data=rainValues; rainFocusChart.update('none');
}
async function updateRainFocus() { if(!document.body.classList.contains('dashboard-layout-rain'))return; try { const r=await fetch('/api/rain-focus?station='+currentStation+'&t='+Date.now(),{cache:'no-store'}); if(r.ok)renderRainFocus(await r.json(),lastRainData); } catch(e){console.error(e);} }

function updateStationSummaryModeUI() {
    const isImd = stationSummaryRainMode === 'imd';
    const title = document.getElementById('stationSummaryTitle');
    const button24h = document.getElementById('stationSummary24h');
    const buttonImd = document.getElementById('stationSummaryImd');
    const mobileToggle = document.getElementById('stationSummaryMobileToggle');
    if (title) title.textContent = 'Station Summary';
    if (button24h) button24h.classList.toggle('is-active', !isImd);
    if (buttonImd) buttonImd.classList.toggle('is-active', isImd);
    if (mobileToggle) mobileToggle.setAttribute('aria-label', isImd ? 'Switch to 24 hour rainfall format' : 'Switch to 8:30 to 8:30 rainfall format');
}

function setStationSummaryRainMode(mode) {
    stationSummaryRainMode = mode === 'imd' ? 'imd' : '24h';
    localStorage.setItem('stationSummaryRainMode', stationSummaryRainMode);
    updateStationSummaryModeUI();
    if (isStationSummaryRoute()) updateStationSummary();
}

function toggleStationSummaryRainMode() {
    setStationSummaryRainMode(stationSummaryRainMode === 'imd' ? '24h' : 'imd');
}

function isStationSummaryRoute() {
    return window.location.pathname.replace(/\\/+$/, '') === '/station-summary';
}

function toggleDashboardNav() {
    const drawer = document.getElementById('dashboardNavDrawer');
    if (drawer.classList.contains('is-open')) closeDashboardNav();
    else openDashboardNav();
}

function openDashboardNav() {
    document.getElementById('dashboardNavDrawer').classList.add('is-open');
    document.getElementById('dashboardNavOverlay').classList.add('is-open');
    document.getElementById('dashboardNavDrawer').setAttribute('aria-hidden', 'false');
    document.getElementById('dashboardNavToggle').setAttribute('aria-expanded', 'true');
    document.body.classList.add('dashboard-nav-open');
}

function closeDashboardNav() {
    document.getElementById('dashboardNavDrawer').classList.remove('is-open');
    document.getElementById('dashboardNavOverlay').classList.remove('is-open');
    document.getElementById('dashboardNavDrawer').setAttribute('aria-hidden', 'true');
    document.getElementById('dashboardNavToggle').setAttribute('aria-expanded', 'false');
    document.body.classList.remove('dashboard-nav-open');
}

function updateDashboardNavState() {
    updateDashboardModePalette();
}

function navigateDashboardNav(destination) {
    const target = destination === 'summary' ? '/station-summary' : '/';
    closeDashboardNav();
    if (window.location.pathname !== target) window.history.pushState({}, '', target);
    renderCurrentRoute();
}

function formatStationSummaryValue(value, unit) {
    const numeric = Number(value);
    if (value === null || value === undefined || !Number.isFinite(numeric)) return '—';
    // Keep inactive rain-rate values visually quiet and consistent. Once rain
    // starts, retain one decimal place for the actual calculated rate.
    if (unit === ' mm/h' && numeric === 0) return '0' + unit;
    return numeric.toFixed(1) + unit;
}

function openStationFromSummary(stationId) {
    if (isStationSummaryRoute()) window.history.pushState({}, '', '/');
    switchStation(stationId);
    renderCurrentRoute();
}

function renderStationSummaryMap(recordsByStation, rainLeaderId, rainfallFn) {
    const panel = document.getElementById('stationSummaryMapPanel');
    if (!panel) return;
    const isNight = document.body.classList.contains('is-night');
    const gridStroke = isNight ? '#1E2422' : '#E2E9E4';
    const coastStroke = isNight ? '#4A5952' : '#7D9288';
    const seaFill = isNight ? '#38BDF8' : '#0369A1';
    const seaOpacity = isNight ? '0.07' : '0.06';
    const textMain = isNight ? '#DFE3E1' : '#181D1C';
    const textMuted = isNight ? '#BFC9BF' : '#3F4941';
    const bayLabel = isNight ? '#7E96A4' : '#4E6B7A';
    const accentLive = isNight ? '#86D8A5' : '#005230';
    const accentRain = isNight ? '#38BDF8' : '#0369A1';

    const coords = {
        ayyapakkam: { x: 92, y: 82, label: 'Ayyapakkam', labelY: 64, subY: 103 },
        annanagar: { x: 230, y: 101, label: 'Monsoon ANW', labelY: 83, subY: 122 },
        kknagar: { x: 212, y: 182, label: 'KK Nagar', labelY: 162, subY: 205 },
        neelangarai: { x: 313, y: 352, textX: 298, anchor: 'end', label: 'Neelangarai', labelY: 348, subY: 363 },
        chromepet: { x: 113, y: 345, label: 'Chromepet', labelY: 312, subY: 326 },
        sanatorium: { x: 89, y: 373, label: 'Sanatorium', labelY: 394, subY: 408 }
    };

    const byId = {};
    const temps = [];
    recordsByStation.forEach(function(rec) {
        byId[rec.id] = rec;
        if (rec.available !== false) {
            const t = Number(rec.temperature);
            if (Number.isFinite(t)) temps.push(t);
        }
    });

    const spreadText = temps.length
        ? Math.min.apply(null, temps).toFixed(1) + '° – ' + Math.max.apply(null, temps).toFixed(1) + '°C'
        : '--';

    const nodesMarkup = Object.keys(coords).map(function(id) {
        const pos = coords[id];
        const rec = byId[id] || { available: false };
        const rainVal = rec.available !== false ? rainfallFn(rec) : 0;
        const rateVal = rec.available !== false ? Math.max(0, Number(rec.rainRate) || 0) : 0;
        const tempVal = rec.available !== false && Number.isFinite(Number(rec.temperature))
            ? Number(rec.temperature).toFixed(1) + '°C'
            : '--';
        const isRaining = rateVal > 0;
        const isLeader = id === rainLeaderId && rainVal > 0;
        const temperatureNumber = Number(rec.temperature);
        const tempColor = !Number.isFinite(temperatureNumber) ? textMuted
            : temperatureNumber >= 34 ? '#E05252'
            : temperatureNumber >= 30 ? '#E69A22'
            : temperatureNumber >= 26 ? '#22A7C5'
            : '#367CC3';
        const rainColor = rainVal >= 50 ? '#7C3AED'
            : rainVal >= 20 ? '#2563EB'
            : rainVal > 0 ? accentRain
            : (isNight ? '#62756B' : '#789087');
        const outerR = isLeader ? 12 : 10;
        const coreR = isLeader ? 5.5 : 4.5;
        const titleText = pos.label + (isLeader ? ' (#1)' : '');
        const textX = pos.textX || pos.x;
        const anchor = pos.anchor || 'middle';
        const subMarkup = rec.available === false
            ? '<text x="' + textX + '" y="' + pos.subY + '" text-anchor="' + anchor + '" fill="' + textMuted + '" font-family="Red Hat Mono, monospace" font-size="10" font-weight="600">Offline</text>'
            : '<text x="' + textX + '" y="' + pos.subY + '" text-anchor="' + anchor + '" font-family="Red Hat Mono, monospace" font-size="10" font-weight="600"><tspan fill="' + tempColor + '">' + tempVal + '</tspan><tspan fill="' + textMuted + '"> · </tspan><tspan fill="' + rainColor + '">' + rainVal.toFixed(1) + ' mm</tspan></text>';

        return '<g class="ss-svg-node" data-station-id="' + id + '" role="button" tabindex="0" aria-label="Open ' + pos.label + ' dashboard">' +
            (isLeader ? '<circle cx="' + pos.x + '" cy="' + pos.y + '" r="' + (outerR + 5) + '" fill="none" stroke="' + rainColor + '" stroke-width="1" stroke-opacity="0.32" stroke-dasharray="2 3"/>' : '') +
            '<circle cx="' + pos.x + '" cy="' + pos.y + '" r="' + outerR + '" fill="' + rainColor + '" fill-opacity="0.10" stroke="' + rainColor + '" stroke-width="' + (isLeader ? '1.7' : '1.25') + '"/>' +
            '<circle cx="' + pos.x + '" cy="' + pos.y + '" r="' + coreR + '" fill="' + tempColor + '" stroke="' + (isNight ? '#0A0F0E' : '#FFFFFF') + '" stroke-width="1.5"/>' +
            '<text x="' + textX + '" y="' + pos.labelY + '" text-anchor="' + anchor + '" fill="' + textMain + '" font-family="Plus Jakarta Sans, sans-serif" font-size="' + (isLeader ? '13' : '12') + '" font-weight="' + (isLeader ? '700' : '600') + '">' + titleText + '</text>' +
            subMarkup +
            '</g>';
    }).join('');

    // Chennai's coast is almost north–south in this local view. The prior
    // diagonal was geographically distracting, especially on wide screens.
    const coastPath = 'M394,0 C386,84 382,166 371,250 C363,316 354,382 347,440';
    const seaAreaPath = coastPath + ' L460,440 L460,0 Z';
    const shelfPath = 'M425,0 C417,84 413,166 402,250 C394,316 385,382 378,440';

    panel.innerHTML =
        '<div class="ss-map-head"><span>Chennai Weather Field</span><span class="ss-map-coords">13.04°N · 80.20°E</span></div>' +
        '<div class="ss-map-canvas">' +
            '<svg viewBox="0 0 460 440" style="width:100%;height:auto;display:block;" aria-label="Chennai 6-station spatial rainfall schematic">' +
                '<line x1="92" y1="0" x2="92" y2="440" stroke="' + gridStroke + '" stroke-width="1"/>' +
                '<line x1="184" y1="0" x2="184" y2="440" stroke="' + gridStroke + '" stroke-width="1"/>' +
                '<line x1="276" y1="0" x2="276" y2="440" stroke="' + gridStroke + '" stroke-width="1"/>' +
                '<line x1="0" y1="110" x2="460" y2="110" stroke="' + gridStroke + '" stroke-width="1"/>' +
                '<line x1="0" y1="220" x2="460" y2="220" stroke="' + gridStroke + '" stroke-width="1"/>' +
                '<line x1="0" y1="330" x2="460" y2="330" stroke="' + gridStroke + '" stroke-width="1"/>' +
                '<path d="' + seaAreaPath + '" fill="' + seaFill + '" fill-opacity="' + seaOpacity + '"/>' +
                '<path d="' + shelfPath + '" fill="none" stroke="' + coastStroke + '" stroke-width="1" stroke-opacity="0.35" stroke-dasharray="3 5"/>' +
                '<path d="' + coastPath + '" fill="none" stroke="' + coastStroke + '" stroke-width="2" stroke-linecap="round"/>' +
                '<text x="423" y="220" text-anchor="middle" fill="' + bayLabel + '" font-family="Red Hat Mono, monospace" font-size="10" letter-spacing="1.4" transform="rotate(-88 423 220)">BAY OF BENGAL</text>' +
                nodesMarkup +
            '</svg>' +
        '</div>' +
        '<div class="ss-map-foot"><span class="ss-map-key"><i></i> Temperature core · Rain ring</span><span class="ss-map-spread">' + spreadText + '</span></div>';

    panel.querySelectorAll('.ss-svg-node[data-station-id]').forEach(function(node) {
        const stationId = node.dataset.stationId;
        node.addEventListener('click', function() { openStationFromSummary(stationId); });
        node.addEventListener('keydown', function(event) {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openStationFromSummary(stationId);
            }
        });
    });
}

let lastStationSummaryRecords = null;
function renderStationSummaryCards(records) {
    if (records) lastStationSummaryRecords = records;
    const byId = {};
    (records || []).forEach(function(record) { byId[record.id] = record; });
    const grid = document.getElementById('stationSummaryGrid');
    if (!grid) return;

    const rainfall = function(record) {
        const value = stationSummaryRainMode === 'imd' ? record.rainfallImd : record.rainfall24h;
        return Math.max(0, Number(value) || 0);
    };
    const recordsByStation = stationSummaryStations.map(function(station) {
        return Object.assign({}, station, byId[station.id] || { available: false });
    });
    const available = recordsByStation.filter(function(record) { return record.available !== false; });
    const unavailable = recordsByStation.filter(function(record) { return record.available === false; });
    available.sort(function(left, right) { return rainfall(right) - rainfall(left) || left.name.localeCompare(right.name); });
    const rainingStations = available.filter(function(record) { return (Number(record.rainRate) || 0) > 0; });
    const networkNote = document.getElementById('stationSummaryNetworkNote');
    if (networkNote) {
        if (rainingStations.length) {
            const strongest = rainingStations.slice().sort(function(a, b) { return (Number(b.rainRate) || 0) - (Number(a.rainRate) || 0); })[0];
            networkNote.style.display = 'flex';
            networkNote.innerHTML = '<strong>Rain at ' + rainingStations.length + ' station' + (rainingStations.length === 1 ? '' : 's') + '</strong><span>Strongest: ' + strongest.name + ' · ' + Number(strongest.rainRate).toFixed(1) + ' mm/h</span>';
        } else {
            networkNote.style.display = 'none';
            networkNote.textContent = '';
        }
    }

    const rainLeaderId = available.length && rainfall(available[0]) > 0 ? available[0].id : null;
    renderStationSummaryMap(recordsByStation, rainLeaderId, rainfall);

    const rainWindowLabel = 'RAIN';
    const cardMarkup = available.map(function(data, index) {
        const temperature = formatStationSummaryValue(data.temperature, '°C');
        const rainNum = rainfall(data);
        const rainfallValue = formatStationSummaryValue(
            stationSummaryRainMode === 'imd' ? data.rainfallImd : data.rainfall24h,
            ' mm'
        );
        const currentRate = formatStationSummaryValue(data.rainRate, ' mm/h');
        const maxRate = formatStationSummaryValue(data.maxRainRate, ' mm/h');
        const isRaining = (Number(data.rainRate) || 0) > 0;
        const statusBadge = (isRaining ? 'RAIN' : 'LIVE') + (index === 0 && rainNum > 0 ? ' · #1' : '');
        const rainState = isRaining ? '<span class="station-summary-rain-state is-raining">Rain active · ' + Number(data.rainRate).toFixed(1) + ' mm/h</span>' : '';
        return '<article class="station-summary-radar-card station-radar-' + data.id + (index === 0 && rainNum > 0 ? ' is-rain-leader' : '') + (isRaining ? ' is-raining' : '') + '" data-station-id="' + data.id + '" role="button" tabindex="0" aria-label="Open ' + data.name + ' dashboard">' +
            '<div class="station-summary-radar-header"><span class="station-summary-radar-name">' + data.name + '</span><span class="station-summary-radar-live">' + statusBadge + '</span></div>' +
            '<div class="station-summary-radar-main"><div class="station-summary-temp-readout"><span class="station-summary-temp-label">Temperature</span><span class="station-summary-temp-value">' + temperature.replace('°C', '<small>°C</small>') + '</span></div><span class="station-summary-temp-rain-divider" aria-hidden="true"></span>' +
                '<div class="station-summary-rain-core"><span class="station-summary-rain-label">' + rainWindowLabel + '</span><span class="station-summary-rain-value">' + rainfallValue.replace(' mm', '<small>mm</small>') + '</span>' + rainState + '</div></div>' +
            '<div class="station-summary-radar-rates"><div class="station-summary-radar-rate"><span class="station-summary-radar-rate-label">Current RR</span><span class="station-summary-radar-rate-value">' + currentRate.replace(' mm/h', ' <small>mm/h</small>') + '</span></div>' +
            '<div class="station-summary-radar-rate max"><span class="station-summary-radar-rate-label">Max RR</span><span class="station-summary-radar-rate-value">' + maxRate.replace(' mm/h', ' <small>mm/h</small>') + '</span></div></div></article>';
    });

    const unavailableMarkup = unavailable.map(function(station) {
        return '<article class="station-summary-radar-card station-radar-' + station.id + ' summary-loading"><div class="station-summary-radar-header"><span class="station-summary-radar-name">' + station.name + '</span></div><div class="summary-loading-content"><div class="summary-spinner"></div><p class="summary-loading-text">Loading...</p><div class="summary-dots"><span></span><span></span><span></span></div></div></article>';
    });
    grid.innerHTML = cardMarkup.concat(unavailableMarkup).join('');
    grid.querySelectorAll('.station-summary-radar-card[data-station-id]').forEach(function(card) {
        const stationId = card.dataset.stationId;
        card.addEventListener('click', function() { openStationFromSummary(stationId); });
        card.addEventListener('keydown', function(event) {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openStationFromSummary(stationId);
            }
        });
    });
}

async function updateStationSummary() {
    if (stationSummaryUpdating || !isStationSummaryRoute()) return;
    stationSummaryUpdating = true;
    try {
        const response = await fetch('/api/station-summary?t=' + Date.now(), { cache: 'no-store' });
        if (!response.ok) throw new Error('Summary request failed');
        const data = await response.json();
        renderStationSummaryCards(data.stations);
    } catch (error) {
        renderStationSummaryCards(stationSummaryStations.map(function(station) {
            return { id: station.id, available: false };
        }));
    } finally {
        stationSummaryUpdating = false;
    }
}

function showStationSummaryPage() {
    document.body.classList.add('station-summary-active');
    document.getElementById('page-dashboard').style.display = 'none';
    document.getElementById('page-summary').style.display = 'none';
    document.getElementById('page-historical').style.display = 'none';
    document.getElementById('page-station-summary').style.display = 'block';
    document.getElementById('tab-dash').classList.remove('active');
    document.getElementById('tab-sum').classList.remove('active');
    document.getElementById('tab-hist').classList.remove('active');
    updateStationSummaryModeUI();
    renderStationSummaryCards();
    updateStationSummary();
}

function renderCurrentRoute() {
    if (isStationSummaryRoute()) showStationSummaryPage();
    else showPage('dashboard');
    updateDashboardNavState();
}

window.addEventListener('popstate', renderCurrentRoute);
document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape') closeDashboardNav();
});

function switchStation(id) {
    currentStation = id;
    localStorage.setItem('weatherStation', id);

    document.getElementById('opt-kknagar').classList.toggle('active', id === 'kknagar');
    document.getElementById('opt-neelangarai').classList.toggle('active', id === 'neelangarai');
    document.getElementById('opt-ayyapakkam').classList.toggle('active', id === 'ayyapakkam');
    document.getElementById('opt-sanatorium').classList.toggle('active', id === 'sanatorium');
    document.getElementById('opt-annanagar').classList.toggle('active', id === 'annanagar');
    document.getElementById('opt-chromepet').classList.toggle('active', id === 'chromepet');

    document.getElementById('station-title').textContent =
    id === 'kknagar' ? 'KK Nagar Weather Station' : 
    id === 'neelangarai' ? 'Neelangarai Weather Station' :
    id === 'ayyapakkam' ? 'Ayyapakkam Weather Station' :
    id === 'annanagar' ? 'Madras - Monsoon ANW Weather Station' :
    id === 'chromepet' ? 'Chromepet Weather Station' :
    'Sanatorium Weather Station';

    updateHistoricalTabAvailability();
    closeStationMenu();
    graphDataLoaded = false;
    if (isStationSummaryRoute()) {
        updateStationSummary();
        return;
    }
    update();
}

function updateHistoricalTabAvailability() {
    const historicalTab = document.getElementById('tab-hist');
    const historicalPage = document.getElementById('page-historical');
    const tabs = document.querySelector('.container > .nav-tabs');
    const isKKNagar = currentStation === 'kknagar';
    if (!historicalTab || !tabs) return;

    historicalTab.hidden = !isKKNagar;
    historicalTab.setAttribute('aria-hidden', String(!isKKNagar));
    tabs.classList.toggle('history-unavailable', !isKKNagar);

    // If a user changes station while viewing history, never leave the KK
    // Nagar-only archive on screen for the newly selected station.
    if (!isKKNagar && historicalPage && historicalPage.style.display !== 'none') {
        showPage('dashboard');
    }
}

function toggleStationMenu() {
    document.getElementById('stationMenu').classList.toggle('open');
    document.getElementById('titleTrigger').classList.toggle('open');
}

function closeStationMenu() {
    document.getElementById('stationMenu').classList.remove('open');
    document.getElementById('titleTrigger').classList.remove('open');
}

document.addEventListener('click', function(e) {
    const picker = document.getElementById('stationPicker');
    if (picker && !picker.contains(e.target)) closeStationMenu();
});



// Apply saved station on load

        let charts = {};
        let liveWindSpeed = 0, liveWindDeg = 0, particles = [];
        let graphDataLoaded = false;

        switchStation(currentStation);
        
        const wCanvas = document.getElementById('windCanvas');
        const ctxW = wCanvas.getContext('2d');

        for(let i=0; i<40; i++) { particles.push({ x: Math.random() * 800, y: Math.random() * 800, s: 0.6 + Math.random() }); }

        Chart.register({
            id: 'customChartEnhancements',
            afterDraw: (chart) => {
                if (chart.tooltip?._active?.length) {
                    const x = chart.tooltip._active[0].element.x;
                    const yAxis = chart.scales.y;
                    const ctx = chart.ctx;
                    ctx.save(); ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(x, yAxis.top); ctx.lineTo(x, yAxis.bottom);
                    ctx.lineWidth = 1; ctx.strokeStyle = document.body.classList.contains('is-night') ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.1)';
                    ctx.stroke(); ctx.restore();
                }
            },
            afterDatasetsDraw: (chart) => {
                const { ctx, data } = chart;
                const dataset = data.datasets[0];
                if (!dataset || !dataset.data || dataset.data.length < 2) return;
                const maxVal = Math.max(...dataset.data);
                const maxIndex = dataset.data.indexOf(maxVal);
                const meta = chart.getDatasetMeta(0);
                const point = meta.data[maxIndex];
                if (point && maxVal > -50) { 
                    ctx.save(); ctx.beginPath(); ctx.arc(point.x, point.y, 5, 0, 2 * Math.PI); ctx.strokeStyle = dataset.borderColor; ctx.lineWidth = 2; ctx.stroke();
                    ctx.beginPath(); ctx.arc(point.x, point.y, 2, 0, 2 * Math.PI); ctx.fillStyle = '#fff'; ctx.fill();
                    ctx.fillStyle = document.body.classList.contains('is-night') ? '#94a3b8' : '#475569'; ctx.font = 'bold 10px Outfit'; ctx.textAlign = 'center'; ctx.fillText('MAX', point.x, point.y - 12); ctx.restore();
                }
            }
        });

        function applyTheme() {
            const hour = new Date().getHours();
            const isDark = currentMode === 'dark' || (currentMode === 'auto' && (hour >= 18 || hour < 6));
            
            if (isDark) {
                document.body.classList.add('is-night');
            } else {
                document.body.classList.remove('is-night');
            }

            document.querySelectorAll('#themeToggle .theme-btn').forEach(btn => btn.classList.remove('active'));
            if (currentMode === 'light') document.getElementById('btn-light').classList.add('active');
            else if (currentMode === 'dark') document.getElementById('btn-dark').classList.add('active');
            else document.getElementById('btn-auto').classList.add('active');

            if (charts.cT) updateChartColors();
            if (rainFocusChart) updateRainFocus();
            if (typeof isStationSummaryRoute === 'function' && isStationSummaryRoute() && typeof renderStationSummaryCards === 'function' && lastStationSummaryRecords) {
                renderStationSummaryCards(lastStationSummaryRecords);
            }
        }

        document.getElementById('btn-light').onclick = () => { currentMode = 'light'; localStorage.setItem('weatherMode', 'light'); applyTheme(); };
        document.getElementById('btn-dark').onclick = () => { currentMode = 'dark'; localStorage.setItem('weatherMode', 'dark'); applyTheme(); };
        document.getElementById('btn-auto').onclick = () => { currentMode = 'auto'; localStorage.setItem('weatherMode', 'auto'); applyTheme(); };

        function updateChartColors() {
            const gridColor = document.body.classList.contains('is-night') ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)';
            const textColor = document.body.classList.contains('is-night') ? '#94a3b8' : '#64748b';
            Object.values(charts).forEach(chart => {
                chart.options.scales.y.grid.color = gridColor;
                chart.options.scales.y.ticks.color = textColor;
                chart.options.scales.x.ticks.color = textColor;
                chart.update('none');
            });
        }

        function setupChart(id, label, color, minVal = null) {
            const canvas = document.getElementById(id);
            const ctx = canvas.getContext('2d');
            const gradient = ctx.createLinearGradient(0, 0, 0, 300);
            gradient.addColorStop(0, color + '40'); gradient.addColorStop(1, color + '00');
            return new Chart(ctx, { 
                type: 'line', 
                data: { labels: [], datasets: [{ label: label, data: [], borderColor: color, backgroundColor: gradient, fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2 }] }, 
                options: { 
                    responsive: true, maintainAspectRatio: false, 
                    interaction: { intersect: false, mode: 'index' },
                    plugins: { tooltip: { enabled: true }, legend: { display: false } }, 
                    scales: { y: { min: minVal }, x: { ticks: { maxTicksLimit: 8 } } } 
                } 
            });
        }
        
        function updateValueWithFade(id, newValue, decimals = 1, suffix = "") {
    const obj = document.getElementById(id);
    if (!obj) return;
    const val = newValue !== undefined && newValue !== null ? newValue : 0;
    const formattedValue = parseFloat(val).toFixed(decimals) + suffix;

    if (obj.innerText !== formattedValue) {
        obj.style.transition = 'none';
        obj.style.opacity = "0";
        obj.style.transform = "translateY(6px)";
        
        setTimeout(() => {
            obj.innerHTML = '<span class="num-flip">' + formattedValue + '</span>';
            obj.style.transition = 'opacity 0.3s ease, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1)';
            obj.style.opacity = "1";
            obj.style.transform = "translateY(0)";
        }, 50);
    }
}


        // NEW 24H SUB TAB LOGIC (FIXED)
        async function switchSubView(type) {
            document.getElementById('sub-view-summary').style.display = type === 'summary' ? 'block' : 'none';
            document.getElementById('sub-view-graphs').style.display = type === 'graphs' ? 'block' : 'none';
            
            document.getElementById('btn-sub-sum').classList.toggle('active', type === 'summary');
            document.getElementById('btn-sub-graph').classList.toggle('active', type === 'graphs');

            if (type === 'graphs' && !graphDataLoaded) {
                document.getElementById('graphs-loading').style.display = 'block';
                document.getElementById('graphs-error').style.display = 'none';
                document.getElementById('graphs-wrapper-inner').style.display = 'none';
                await fetchGraphDataFromDB();
            } else if (type === 'graphs' && graphDataLoaded) {
                document.getElementById('graphs-wrapper-inner').style.display = 'grid';
            }
        }

        async function fetchGraphDataFromDB() {
            try {
                const res = await fetch('/api/history_graphs?station=' + currentStation + '&t=' + Date.now(), { cache: 'no-store' });
                if (!res.ok) throw new Error("Failed response");
                const history = await res.json();
                
                document.getElementById('graphs-loading').style.display = 'none';
                
                if (history && history.length > 0) {
                    document.getElementById('graphs-wrapper-inner').style.display = 'grid';
                    
                    // Delay slightly to allow the browser to paint the grid before Chart.js calculates sizes
                    setTimeout(() => {
                        const labels = history.map(h => new Date(h.time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }));       
                        if(!charts.cT) { 
                            charts.cT = setupChart('cT', 'Temp °C', '#ef4444'); 
                            charts.cH = setupChart('cH', 'Humidity %', '#10b981'); 
                            charts.cW = setupChart('cW', 'Wind km/h', '#f59e0b'); 
                            charts.cR = setupChart('cR', 'Rain mm', '#3b82f6', 0); 
                            applyTheme(); 
                        }
                        charts.cT.data.labels = labels; charts.cT.data.datasets[0].data = history.map(h => h.temp); charts.cT.update('none');
                        charts.cH.data.labels = labels; charts.cH.data.datasets[0].data = history.map(h => h.hum); charts.cH.update('none');
                        charts.cW.data.labels = labels; charts.cW.data.datasets[0].data = history.map(h => h.wind); charts.cW.update('none');
                        charts.cR.data.labels = labels; charts.cR.data.datasets[0].data = history.map(h => h.rain); charts.cR.update('none');
                        graphDataLoaded = true;
                    }, 50); 
                } else {
                    document.getElementById('graphs-error').innerText = "No graph data available for today yet.";
                    document.getElementById('graphs-error').style.display = 'block';
                }
            } catch (err) { 
                console.error("Error drawing graphs:", err); 
                document.getElementById('graphs-loading').style.display = 'none';
                document.getElementById('graphs-error').style.display = 'block';
            }
        }

        let rainStatusRequestInFlight = false;

        function renderRainRateValues(rate, maxRate, maxRateTime) {
            const current = Number(rate) || 0;
            const peak = Number(maxRate) || 0;
            const rateElement = document.getElementById('r_rate');
            const maxElement = document.getElementById('mr');
            const currentText = current > 0 ? current.toFixed(1) : '0';
            if (rateElement) rateElement.innerHTML = currentText + '<span style="font-size:11px; font-weight:600; color:var(--muted); margin-left:3px;">mm/h</span>';
            if (maxElement) {
                maxElement.innerHTML = peak > 0
                    ? peak.toFixed(1) + '<span style="font-size:11px; font-weight:600; color:var(--muted); margin-left:3px;">mm/h</span> <span style="font-size:9px; color:var(--muted); font-weight:500; opacity:0.75;">' + (maxRateTime || '') + '</span>'
                    : '0<span style="font-size:11px; font-weight:600; color:var(--muted); margin-left:3px;">mm/h</span>';
            }
        }

        async function refreshRainRateOnly() {
            if (rainStatusRequestInFlight || document.visibilityState !== 'visible' || isStationSummaryRoute()) return;
            rainStatusRequestInFlight = true;
            try {
                const response = await fetch('/api/rain-status?station=' + currentStation, { cache: 'no-store' });
                if (!response.ok) return;
                const status = await response.json();
                if (!status || status.error) return;
                renderRainRateValues(status.rate, status.maxRate, status.maxRateTime);
            } catch (error) {
                console.error('Rain status refresh failed:', error);
            } finally {
                rainStatusRequestInFlight = false;
            }
        }

        var rainMode = localStorage.getItem('rainMode') || '24h';
        var lastRainData = null;
        var imdHistoryRows = [];

        function setRainMode(mode) {
            rainMode = mode;
            localStorage.setItem('rainMode', mode);
            renderRainMode();
            // previous-day history disabled
        }

        function toggleRainMode() {
            setRainMode(rainMode === 'imd' ? '24h' : 'imd');
        }

        function renderRainMode() {
            var windowLabel = document.getElementById('r_window');
            var box = document.getElementById('r_imd_box');
            if (windowLabel) windowLabel.innerText = rainMode === 'imd' ? '8:30–8:30' : '24H';
            if (!lastRainData) return;

            if (rainMode !== 'imd') {
                box.style.display = 'none';
                updateValueWithFade('r_tot', lastRainData.total, 1);
                return;
            }

            box.style.display = 'block';
            var imd = lastRainData.imd;
            if (imd && imd.total !== null && imd.total !== undefined) {
                updateValueWithFade('r_tot', imd.total, 1);
            } else {
                document.getElementById('r_tot').innerText = '--';
            }
            document.getElementById('r_imd_since').innerText = '';
            renderImdHistory();
        }

        function loadImdHistory() {
            fetch('/api/imd-history?station=' + currentStation + '&t=' + Date.now(), { cache: 'no-store' })
                .then(function (r) { return r.json(); })
                .then(function (rows) {
                    imdHistoryRows = Array.isArray(rows) ? rows : [];
                    renderImdHistory();
                })
                .catch(function (e) { console.error(e); });
        }

        function renderImdHistory() {
            // Previous-day history is no longer shown; only the current 8:30–8:30 total is.
            var list = document.getElementById('r_imd_list');
            if (list) list.innerHTML = '';
            return;
            var html = '';
            imdHistoryRows.slice(0, 7).forEach(function (row) {
                var start = new Date(row.date + 'T12:00:00+05:30');
                var end = new Date(start.getTime() + 86400000);
                var fmt = { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' };
                var label = start.toLocaleDateString('en-IN', fmt) + ' → ' + end.toLocaleDateString('en-IN', fmt);
                html += '<div class="rain-imd-row"><span>' + label + '</span><span>' + Number(row.mm).toFixed(1) + ' mm</span></div>';
            });
            list.innerHTML = html;
        }

        async function update() {
            if (isStationSummaryRoute()) {
                updateStationSummary();
                return;
            }
            try {
                const res = await fetch('/weather?station=' + currentStation + '&v=' + Date.now()); 
                const d = await res.json(); 
                if (!d || d.error) return;

                updateValueWithFade('t', d.temp.current, 1);
                updateValueWithFade('w', d.wind.speed, 1);
                lastRainData = d.rain;
                renderRainMode();
                if (document.body.classList.contains('dashboard-layout-rain')) updateRainFocus();
                // previous-day history disabled
                renderRainRateValues(d.rain.rate, d.rain.maxR, d.rain.maxRTime);
                updateValueWithFade('wg', d.wind.gust, 1, ' km/h'); 

                document.getElementById('tTrendBox').innerHTML = d.temp.rate > 0 ? '<span class="trend-up">▲</span> +' + d.temp.rate + '°C /hr' : d.temp.rate < 0 ? '<span class="trend-down">▼</span> ' + d.temp.rate + '°C /hr' : '● Steady';
                document.getElementById('mx').innerHTML = d.temp.max + '°C <span class="time-mark">' + d.temp.maxTime + '</span>';
                document.getElementById('mn').innerHTML = d.temp.min + '°C <span class="time-mark">' + d.temp.minTime + '</span>';
                const feels = d.temp.realFeel;
                const heatColor = feels >= 54 ? '#ef4444' : feels >= 41 ? '#f97316' : feels >= 32 ? '#eab308' : 'var(--text)';
                document.getElementById('rf').style.color = heatColor;
                document.getElementById('rf').innerText = feels + '°C';
                document.getElementById('h_val').innerHTML = d.atmo.hum + '% ' + (d.atmo.hTrend > 0 ? '▲' : d.atmo.hTrend < 0 ? '▼' : '●');
                document.getElementById('d_val').innerText = d.temp.dew + '°C';
                
                document.getElementById('wd_bracket').innerText = '(' + d.wind.card + ')';
                document.getElementById('mw').innerHTML = d.wind.maxS + ' km/h <span class="time-mark">' + d.wind.maxSTime + '</span>';
                document.getElementById('mg').innerHTML = d.wind.maxG + ' km/h <span class="time-mark">' + d.wind.maxGTime + '</span>';
                document.getElementById('needle').style.transform = 'rotate(' + d.wind.deg + 'deg)';
                liveWindSpeed = d.wind.speed; liveWindDeg = d.wind.deg;
                
                document.getElementById('r_month').innerText = d.rain.monthly + ' mm';
                document.getElementById('r_season_label').innerText = d.rain.seasonLabel || 'SWM';
                document.getElementById('r_swm').innerText = (d.rain.seasonTotal ?? d.rain.swm) + ' mm';
                document.getElementById('r_year').innerText = d.rain.yearly + ' mm';
                const pTrend = d.atmo.pTrend;
                if (pTrend >= 0.1) document.getElementById('pIcon').innerHTML = '<span style="color:#ef4444; font-size:14px;">▲</span>';
                else if (pTrend <= -0.1) document.getElementById('pIcon').innerHTML = '<span style="color:#0ea5e9; font-size:14px;">▼</span>';
                else document.getElementById('pIcon').innerHTML = '<span style="color:var(--muted); font-size:12px;">●</span>';

                
                document.getElementById('pr').innerText = d.atmo.press;
                document.getElementById('sol').innerText = d.atmo.sol + ' W/m²'; 
                document.getElementById('uv').innerText = d.atmo.uv;
                document.getElementById('ts').innerText = new Date(d.lastSync).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                
                // POPULATE THE MODERNIZED 24H SUMMARY CARDS
                if(document.getElementById('s-mx')) {
                    document.getElementById('s-mx').innerText = d.temp.max + '°C';
                    document.getElementById('s-mn').innerText = d.temp.min + '°C';
                    document.getElementById('s-mw').innerText = d.wind.maxS + ' km/h';
                    document.getElementById('s-mg').innerText = (d.wind.maxG || d.wind.maxS) + ' km/h';
                    document.getElementById('s-rt').innerText = d.rain.total + ' mm';
                }

                // IF GRAPHS TAB IS OPEN, RE-FETCH GRAPH DATA TO UPDATE
                if (graphDataLoaded && document.getElementById('sub-view-graphs').style.display === 'block') {
                    fetchGraphDataFromDB();
                }

            } catch (e) { console.error(e); }
        }

        function animateWind() {
            wCanvas.width = wCanvas.offsetWidth; wCanvas.height = wCanvas.offsetHeight;
            ctxW.clearRect(0, 0, wCanvas.width, wCanvas.height);
            const rad = (liveWindDeg - 90) * (Math.PI / 180);
            const dx = -Math.cos(rad) * Math.max(0.5, liveWindSpeed * 0.5);
            const dy = -Math.sin(rad) * Math.max(0.5, liveWindSpeed * 0.5);
            ctxW.strokeStyle = document.body.classList.contains('is-night') ? 'rgba(255,255,255,0.1)' : 'rgba(2,132,199,0.08)';
            ctxW.beginPath();
            particles.forEach(p => {
                p.x += dx * p.s; p.y += dy * p.s;
                if (p.x > wCanvas.width) p.x = 0; else if (p.x < 0) p.x = wCanvas.width;
                if (p.y > wCanvas.height) p.y = 0; else if (p.y < 0) p.y = wCanvas.height;
                ctxW.moveTo(p.x, p.y); ctxW.lineTo(p.x - dx, p.y - dy);
            });
            ctxW.stroke(); requestAnimationFrame(animateWind);
        }

        document.body.classList.add('dashboard-layout-' + dashboardLayout);
        applyTheme(); animateWind();
        setInterval(update, 30000);
        // Five-second checks happen only in a visible dashboard tab and use the
        // local buffer/database endpoint above, not the external weather APIs.
        setInterval(refreshRainRateOnly, 5000);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') refreshRainRateOnly();
        });

        function showPage(pageId) {
    if (pageId === 'historical' && currentStation !== 'kknagar') {
        pageId = 'dashboard';
    }
    document.body.classList.remove('station-summary-active');
    // 1. Toggle visibility of the three pages
    document.getElementById('page-dashboard').style.display = pageId === 'dashboard' ? 'block' : 'none';
    document.getElementById('page-summary').style.display = pageId === 'summary' ? 'block' : 'none';
    document.getElementById('page-historical').style.display = pageId === 'historical' ? 'block' : 'none'; // Added this
    document.getElementById('page-station-summary').style.display = 'none';
    
    // 2. Update the active class for the three buttons
    document.getElementById('tab-dash').classList.toggle('active', pageId === 'dashboard');
    document.getElementById('tab-sum').classList.toggle('active', pageId === 'summary');
    document.getElementById('tab-hist').classList.toggle('active', pageId === 'historical'); // Added this

    // 3. Trigger UI generation
    if (pageId === 'summary') {
        showMonthlySummaryUI(); 
    } 
    else if (pageId === 'historical') {
        showHistoricalUI(); // We will define this function next
    }
}

/* --- START CHIP CHOP --- */
let selectedMonth = new Date().toLocaleDateString('en-IN', { month: 'long' });
let selectedYear = new Date().getFullYear().toString();
let monthlySummaryMode = localStorage.getItem('monthlySummaryMode') === 'imd' ? 'imd' : 'calendar';

// 1. Function to show the UI (dropdowns) immediately
window.showMonthlySummaryUI = function() {
    const content = document.getElementById('summary-content');
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const isImd = monthlySummaryMode === 'imd';
    const calendarButtonStyle = isImd
        ? 'background: transparent; color: var(--muted); border: 1px solid var(--border);'
        : 'background: var(--accent); color: white; border: 1px solid var(--accent);';
    const imdButtonStyle = isImd
        ? 'background: var(--accent); color: white; border: 1px solid var(--accent);'
        : 'background: transparent; color: var(--muted); border: 1px solid var(--border);';
    
    let monthOptions = months.map(function(m) {
        var sel = (selectedMonth === m) ? 'selected' : '';
        return '<option value="' + m + '" ' + sel + '>' + m + '</option>';
    }).join('');

    let yearOptions = "";
    const startYear = 2026;
    const endYear = 2032; // Next 7 years from now
    
    for (var y = startYear; y <= endYear; y++) {
        var ySel = (selectedYear == y) ? 'selected' : '';
        yearOptions += '<option value="' + y + '" ' + ySel + '>' + y + '</option>';
    }

    content.innerHTML = \`
        <div class="archive-container" style="animation: fadeIn 0.5s ease;">
            <div style="margin-bottom: 20px; padding: 15px 25px; display: flex; justify-content: space-between; align-items: center; background: var(--card); border-radius: 20px; border: 1px solid var(--border);">
                <div style="font-weight: 800; letter-spacing: 0.5px; color: var(--accent);">\${isImd ? 'MONTHLY ARCHIVES (RAINFALL)' : 'MONTHLY ARCHIVES'}</div>
                <div style="display: flex; gap: 10px;">
                    <select id="monthSelect" class="glass-select">\${monthOptions}</select>
                    <select id="yearSelect" class="glass-select">\${yearOptions}</select>
                    <button onclick="updateArchiveFilter()" style="padding: 6px 12px; margin-left: 8px; background: var(--accent); color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">Get Data</button>
                </div>
            </div>
            <div style="display: flex; gap: 8px; margin: -8px 0 20px; justify-content: center;">
                <button onclick="setMonthlySummaryMode('calendar')" style="padding: 8px 14px; border-radius: 999px; cursor: pointer; font-weight: 700; \${calendarButtonStyle}">24H Format</button>
                <button onclick="setMonthlySummaryMode('imd')" style="padding: 8px 14px; border-radius: 999px; cursor: pointer; font-weight: 700; \${imdButtonStyle}">8:30–8:30 Format</button>
            </div>
            <div id="archive-data-table">
                <div class="card" style="text-align:center; padding:60px; color: var(--muted);">
                    \${isImd ? 'Select a month and click "Get Data" to load rainfall totals (8:30–8:30).' : 'Select a month and click "Get Data" to load records.'}
                </div>
            </div>
        </div>\`;
};

window.setMonthlySummaryMode = function(mode) {
    monthlySummaryMode = mode === 'imd' ? 'imd' : 'calendar';
    localStorage.setItem('monthlySummaryMode', monthlySummaryMode);
    showMonthlySummaryUI();
};

// 2. Updated data fetcher that targets only the table container
async function fetchMonthlySummary() {
    const tableContainer = document.getElementById('archive-data-table');
    if (!tableContainer) return;
    
    tableContainer.innerHTML = '<div class="card" style="text-align:center; padding:40px;">Querying Database...</div>';
    
    try {
        const isImd = monthlySummaryMode === 'imd';
        const monthNumber = new Date(Date.parse(selectedMonth + ' 1, 2000')).getMonth() + 1;
        const res = await fetch(
            isImd
                ? '/api/imd-summary?station=' + currentStation + '&year=' + selectedYear + '&month=' + monthNumber + '&t=' + Date.now()
                : '/api/summary?station=' + currentStation + '&fresh=1&t=' + Date.now(),
            { cache: 'no-store' }
        );
        if (!res.ok) throw new Error('Summary request failed');
        const payload = await res.json();
        const currentKey = \`\${selectedMonth} \${selectedYear}\`;
        const days = isImd ? payload : (payload[currentKey] || []);

        if (days.length === 0) {
            tableContainer.innerHTML = \`
                <div class="card" style="text-align:center; padding:60px; color: var(--muted); font-weight: 600;">
                    \${isImd ? 'No data found' : 'No data recorded for ' + currentKey}
                </div>\`;
            return;
        }

        if (isImd) {
            tableContainer.innerHTML = \`
                <div class="pro-summary-table" style="background: var(--card); border-radius: 15px; overflow: hidden; border: 1px solid var(--border);">
                    <div class="pro-row" style="background: linear-gradient(90deg, var(--badge), color-mix(in srgb, var(--badge) 72%, var(--accent) 28%)); font-weight: 800; font-size: 11px; text-transform: uppercase; display: flex; align-items: center; padding: 15px; border-bottom: 1px solid var(--border); letter-spacing: .06em;">
                        <div style="width: 50%;">Date</div>
                        <div style="width: 50%; text-align: right;">Rainfall</div>
                    </div>
                    \${days.map(function(d) {
                        const date = new Date(d.record_date + 'T12:00:00+05:30');
                        const label = date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
                        return \`
                        <div class="pro-row" style="display: flex; align-items: center; padding: 15px; border-bottom: 1px solid var(--border); transition: background .2s ease;">
                            <div style="width: 50%; font-size: 16px;"><b>\${label}</b></div>
                            <div style="width: 50%; font-weight: 800; color: #3b82f6; text-align: right; font-size: 18px; letter-spacing: -.03em;">\${parseFloat(d.total_rain_mm).toFixed(1)} <small style="font-size:11px; opacity:.72;">mm</small></div>
                        </div>\`;
                    }).join('')}
                </div>\`;
            return;
        }

        tableContainer.innerHTML = \`
            <div class="pro-summary-table" style="background: var(--card); border-radius: 15px; overflow: hidden; border: 1px solid var(--border);">
                <div class="pro-row" style="background: var(--badge); font-weight: 800; font-size: 11px; text-transform: uppercase; display: flex; align-items: center; padding: 15px; border-bottom: 1px solid var(--border);">
                    <div style="width: 20%;">Date</div>
                    <div style="width: 25%; text-align: center;">Temp (H/L)</div>
                    <div style="width: 30%; text-align: center;">Wind / Gust</div>
                    <div style="width: 25%; text-align: right;">Rainfall</div>
                </div>
                \${days.map(function(d) {
                    return \`
                    <div class="pro-row" style="display: flex; align-items: center; padding: 15px; border-bottom: 1px solid var(--border);">
                        <div style="width: 20%; font-size: 16px;"><b>\${new Date(d.record_date).getDate()}</b></div>
                        <div style="width: 25%; display: flex; justify-content: center; gap: 8px;">
                            <span style="color:#ef4444; font-weight: 700;">\${parseFloat(d.max_temp_c).toFixed(1)}°</span>
                            <span style="opacity: 0.3;">/</span>
                            <span style="color:#0ea5e9; font-weight: 700;">\${parseFloat(d.min_temp_c).toFixed(1)}°</span>
                        </div>
                        <div style="width: 30%; font-size: 13px; text-align: center;">
                            \${parseFloat(d.max_wind_kmh).toFixed(1)} <small style="opacity:0.4">/</small> \${parseFloat(d.max_gust_kmh).toFixed(1)} <small>km/h</small>
                        </div>
                        <div style="width: 25%; font-weight: 800; color: #3b82f6; text-align: right;">
                            \${parseFloat(d.total_rain_mm).toFixed(1)} <small>mm</small>
                        </div>
                    </div>\`;
                }).join('')}
            </div>\`;
    } catch (e) {
        tableContainer.innerHTML = '<div class="card" style="color:#ef4444; padding:20px; text-align:center;">Error loading data.</div>';
    }
}

window.updateArchiveFilter = function() {
    selectedMonth = document.getElementById('monthSelect').value;
    selectedYear = document.getElementById('yearSelect').value;
    fetchMonthlySummary();
};
/* --- END CHIP CHOP --- */


window.showHistoricalUI = function() {
    var content = document.getElementById('historical-content');
    var years = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
    var yearOptions = "";
    for (var i = 0; i < years.length; i++) {
        yearOptions += '<option value="' + years[i] + '">' + years[i] + '</option>';
    }

    content.innerHTML = 
        '<div class="archive-container" style="animation: fadeIn 0.4s ease;">' +
            '<div style="margin-bottom: 20px; padding: 15px; background: var(--card); border-radius: 16px; border: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center;">' +
                '<div style="font-weight: 800; color: var(--accent); font-size: 0.8rem; letter-spacing: 1px;">KK NAGAR RAINFALL HISTORY</div>' +
                '<div style="display: flex; gap: 8px;">' +
                    '<select id="histYearSelect" class="glass-select" style="padding: 5px 10px; border-radius: 8px; background: #1e293b; color: white; border: 1px solid #334155;">' +
                        yearOptions +
                    '</select>' +
                    '<button onclick="fetchHistoricalData()" style="padding: 8px 16px; background: #3b82f6; color: white; border: none; border-radius: 10px; font-weight: bold; cursor: pointer;">FETCH</button>' +
                '</div>' +
            '</div>' +
            '<div id="historical-results-table">' +
                '<div style="text-align: center; padding: 50px 20px; color: #64748b; border: 1px dashed var(--border); border-radius: 16px;">' +
                    'Select a year and click "FETCH" to retrieve records.' +
                '</div>' +
            '</div>' +
        '</div>';
};

/* --- ADD THIS: THE MISSING FETCH ENGINE --- */

window.fetchHistoricalData = async function() {
    var year = document.getElementById('histYearSelect').value;
    var resultsTable = document.getElementById('historical-results-table');
    
    resultsTable.innerHTML = '<div style="text-align:center; padding:40px; color: var(--text-muted, #64748b);">Syncing Archive...</div>';

    try {
        var response = await fetch('/api/historical-rain?year=' + year + '&station=' + currentStation + '&t=' + Date.now(), { cache: 'no-store' });
        var result = await response.json();

        if (!result.data || result.data.length === 0) {
            resultsTable.innerHTML = '<div style="text-align:center; padding:40px; color: #ef4444;">No data found for ' + year + '</div>';
            return;
        }

        var months = result.data.filter(function(d) { return d.month_val !== 'Annual'; });
        var annualRow = result.data.find(function(d) { return d.month_val === 'Annual'; });

        var preMonsoonTotal = 0; var swmTotal = 0; var nemTotal = 0;
        months.forEach(function(m) {
            var val = parseFloat(m.rainfall_mm) || 0;
            var mKey = m.month_val.substring(0, 3).toUpperCase();
            if (['JAN', 'FEB', 'MAR', 'APR', 'MAY'].indexOf(mKey) !== -1) preMonsoonTotal += val;
            if (['JUN', 'JUL', 'AUG', 'SEP'].indexOf(mKey) !== -1) swmTotal += val;
            if (['OCT', 'NOV', 'DEC'].indexOf(mKey) !== -1) nemTotal += val;
        });

        var leftCol = months.slice(0, 6);
        var rightCol = months.slice(6, 12);

        function renderCard(d) {
            var rf = parseFloat(d.rainfall_mm) || 0;
            var mKey = d.month_val.substring(0, 3).toUpperCase();
            var mainTextColor = 'var(--text, #1e293b)'; 
            
            // Default Neutral Styles (Jan-May)
            var bgColor = 'var(--card, rgba(30, 41, 59, 0.04))';
            var borderColor = 'var(--border, rgba(255,255,255,0.1))';
            var monthTextColor = 'var(--text-muted, #64748b)';

            if (['JUN', 'JUL', 'AUG', 'SEP'].indexOf(mKey) !== -1) {
                // SWM - Now Amber
                bgColor = 'rgba(245, 158, 11, 0.08)';       
                borderColor = 'rgba(245, 158, 11, 0.4)';
                monthTextColor = '#d97706';
            } else if (['OCT', 'NOV', 'DEC'].indexOf(mKey) !== -1) {
                // NEM - Now Emerald
                bgColor = 'rgba(5, 150, 105, 0.08)';        
                borderColor = 'rgba(5, 150, 105, 0.4)';
                monthTextColor = '#059669';
            }

            return '<div style="background:' + bgColor + '; border: 1.5px solid ' + borderColor + '; border-radius: 12px; padding: 14px; margin-bottom: 10px; text-align: center;">' +
                        '<div style="font-size: 0.75rem; font-weight: 900; color: ' + monthTextColor + '; letter-spacing: 1.2px; text-transform: uppercase; margin-bottom: 4px;">' + d.month_val.substring(0,3) + '</div>' +
                        '<div style="font-size: 1.4rem; font-weight: 900; color: ' + mainTextColor + ';">' + rf.toFixed(1) + '<span style="font-size: 0.8rem; opacity: 0.5; margin-left: 2px;">mm</span></div>' +
                   '</div>';
        }

        var html = '<div style="display: flex; gap: 12px; margin-top: 10px;">';
        html += '<div style="flex: 1;">' + leftCol.map(renderCard).join('') + '</div>';
        html += '<div style="flex: 1;">' + rightCol.map(renderCard).join('') + '</div>';
        html += '</div>';

        // Seasonal Summary Row
        html += '<div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 5px;">';
        var seasonalStyle = 'border-radius: 16px; padding: 20px 5px; text-align: center; border: 2.5px solid;';
        
        // Pre-Monsoon Summary (Neutral)
        html += '<div style="' + seasonalStyle + ' background: var(--card); border-color: var(--border);">' +
                    '<div style="font-size: 0.8rem; font-weight: 900; color: var(--text-muted); letter-spacing: 1px; margin-bottom: 6px;">JAN-MAY</div>' +
                    '<div style="font-size: 1.7rem; font-weight: 900; color: var(--text, #1e293b);">' + preMonsoonTotal.toFixed(1) + '</div>' +
                '</div>';

        // SWM Summary (Amber)
        html += '<div style="' + seasonalStyle + ' background: rgba(245, 158, 11, 0.12); border-color: rgba(245, 158, 11, 0.5);">' +
                    '<div style="font-size: 0.8rem; font-weight: 900; color: #d97706; letter-spacing: 1px; margin-bottom: 6px;">SWM</div>' +
                    '<div style="font-size: 1.7rem; font-weight: 900; color: var(--text, #1e293b);">' + swmTotal.toFixed(1) + '</div>' +
                '</div>';

        // NEM Summary (Emerald)
        html += '<div style="' + seasonalStyle + ' background: rgba(5, 150, 105, 0.12); border-color: rgba(5, 150, 105, 0.5);">' +
                    '<div style="font-size: 0.8rem; font-weight: 900; color: #059669; letter-spacing: 1px; margin-bottom: 6px;">NEM</div>' +
                    '<div style="font-size: 1.7rem; font-weight: 900; color: var(--text, #1e293b);">' + nemTotal.toFixed(1) + '</div>' +
                '</div>';
        html += '</div>';

        // Annual Total Footer (Neutral Theme)
        if (annualRow) {
            html += '<div style="margin-top: 15px; background: var(--card, #f8fafc); border: 2px solid #64748b; border-radius: 18px; padding: 24px; text-align: center; box-shadow: 0 4px 20px rgba(0,0,0,0.08);">' +
                        '<div style="font-size: 0.8rem; color: #64748b; font-weight: 900; letter-spacing: 2px; margin-bottom: 6px;">' + year + ' ANNUAL TOTAL</div>' +
                        '<div style="font-size: 3rem; font-weight: 950; color: var(--text, #1e293b); line-height: 1;">' + parseFloat(annualRow.rainfall_mm).toFixed(1) + '<span style="font-size: 1.2rem; opacity: 0.4; margin-left: 6px; font-weight: 700;">mm</span></div>' +
                    '</div>';
        }

        resultsTable.innerHTML = html;

    } catch (error) {
        resultsTable.innerHTML = '<div style="text-align:center; padding:40px; color: #ef4444;">Connection failed.</div>';
    }
};
let deferredInstallPrompt = null;

const installBanner = document.getElementById('pwa-install-banner');
const installText = document.getElementById('pwa-install-text');
const installButton = document.getElementById('pwa-install-button');
const installClose = document.getElementById('pwa-install-close');

const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function showInstallBanner(message, buttonLabel = 'Install') {
    if (isStandalone) return;
    installText.innerHTML = message;
    installButton.textContent = buttonLabel;
    installBanner.hidden = false;
}

/* Chrome, Edge, Android, and supported desktop browsers */
window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;

    showInstallBanner(
        '<strong>Install Weather Hub</strong><br>Get quick access from your home screen.'
    );
});

/* iPhone/iPad: Safari installation is manual */
if (isIOS && !isStandalone) {
    showInstallBanner(
        '<strong>Install Weather Hub</strong><br>Tap Share, then choose <strong>Add to Home Screen</strong>.',
        'Got it'
    );
}

installButton.addEventListener('click', async () => {
    if (isIOS) {
        installBanner.hidden = true;
        return;
    }

    if (!deferredInstallPrompt) return;

    await deferredInstallPrompt.prompt();
    deferredInstallPrompt = null;
    installBanner.hidden = true;
});

installClose.addEventListener('click', () => {
    installBanner.hidden = true;
});

window.addEventListener('appinstalled', () => {
    installBanner.hidden = true;
    deferredInstallPrompt = null;
});

renderCurrentRoute();

</script>
</body>
</html>
    `;

app.get(["/", "/station-summary"], (req, res) => {
    res.set('Cache-Control', 'no-cache, must-revalidate');
    res.send(renderWeatherApp());
});

if (process.env.NODE_ENV !== 'production') {
    app.listen(3000, () => console.log(`Running at http://localhost:3000`));
}

module.exports = app;
