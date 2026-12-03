import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { supabase } from './supabase';
import { uploadToCloudinary } from './cloudinary';
import { normalizeMobile } from '../utils/phoneUtils';

const BACKUP_VERSION = '1.0';

const SHEET_NAMES = {
  AUCTION: 'Auction_Info',
  TEAMS: 'Teams',
  OWNERS: 'Owners',
  TEAM_OWNERS: 'Team_Owners',
  PLAYERS: 'Players',
  AUCTION_PLAYERS: 'Auction_Players',
  INVITATIONS: 'Invitations',
  SPONSORS: 'Sponsors'
};

const safeStr = (val) => (val === null || val === undefined ? '' : val);

const toNullableStr = (val) => {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  return s === '' ? null : s;
};

const toNullableNum = (val) => {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isNaN(n) ? null : n;
};

const toBool = (val) => {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  if (typeof val === 'string') {
    const low = val.trim().toLowerCase();
    return ['true', 'yes', 'y', '1'].includes(low);
  }
  return false;
};

const getExtFromUrlOrBlob = (url, mimeType = '') => {
  if (mimeType) {
    if (mimeType.includes('png')) return 'png';
    if (mimeType.includes('webp')) return 'webp';
    if (mimeType.includes('gif')) return 'gif';
    if (mimeType.includes('svg')) return 'svg';
    if (mimeType.includes('pdf')) return 'pdf';
    if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
  }
  if (url) {
    const clean = url.split('?')[0].split('#')[0];
    const match = clean.match(/\.([a-zA-Z0-9]{2,5})$/);
    if (match) return match[1].toLowerCase();
  }
  return 'jpg';
};

const sanitizeFilenamePart = (val) => {
  return String(val || 'Auction')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Auction';
};

/**
 * Fetches all database records connected to an auction (100% read-only; never deletes anything).
 */
export const fetchAuctionBackupData = async (auctionId, onProgress = () => {}) => {
  if (!auctionId) throw new Error('Invalid auction selected for backup.');

  onProgress('Fetching tournament settings...', 10);
  const { data: auction, error: auctionErr } = await supabase
    .from('auctions')
    .select('*')
    .eq('id', auctionId)
    .single();
  if (auctionErr) throw new Error(`Failed to fetch auction: ${auctionErr.message}`);

  onProgress('Fetching teams...', 22);
  const { data: teams, error: teamsErr } = await supabase
    .from('auction_teams')
    .select('*')
    .eq('auction_id', auctionId)
    .order('created_at', { ascending: true });
  if (teamsErr) throw new Error(`Failed to fetch teams: ${teamsErr.message}`);

  const teamIds = (teams || []).map(t => t.id);

  onProgress('Fetching auction players...', 36);
  const { data: auctionPlayers, error: apErr } = await supabase
    .from('auction_players')
    .select('*')
    .eq('auction_id', auctionId)
    .order('player_number', { ascending: true });
  if (apErr) throw new Error(`Failed to fetch auction players: ${apErr.message}`);

  onProgress('Fetching owners & team owner mappings...', 50);
  const { data: ownersByAuction } = await supabase
    .from('owners')
    .select('*')
    .eq('auction_id', auctionId);

  let teamOwners = [];
  if (teamIds.length > 0) {
    const { data: toByTeam } = await supabase
      .from('team_owners')
      .select('*')
      .in('team_id', teamIds);
    teamOwners = toByTeam || [];
  }
  const { data: toByAuction } = await supabase
    .from('team_owners')
    .select('*')
    .eq('auction_id', auctionId);

  const teamOwnersMap = new Map();
  [...teamOwners, ...(toByAuction || [])].forEach(to => {
    teamOwnersMap.set(to.id, to);
  });
  const mergedTeamOwners = Array.from(teamOwnersMap.values());

  const linkedOwnerIds = mergedTeamOwners.map(to => to.owner_id).filter(Boolean);
  let extraOwners = [];
  if (linkedOwnerIds.length > 0) {
    const { data: owData } = await supabase
      .from('owners')
      .select('*')
      .in('id', linkedOwnerIds);
    extraOwners = owData || [];
  }

  const ownersMap = new Map();
  [...(ownersByAuction || []), ...extraOwners].forEach(o => {
    ownersMap.set(o.id, o);
  });
  const mergedOwners = Array.from(ownersMap.values());

  // Collect all referenced player IDs (from auction_players and owners.player_id)
  const playerIdsSet = new Set();
  (auctionPlayers || []).forEach(ap => {
    if (ap.player_id) playerIdsSet.add(ap.player_id);
  });
  mergedOwners.forEach(o => {
    if (o.player_id) playerIdsSet.add(o.player_id);
  });

  onProgress('Fetching player profiles...', 68);
  let players = [];
  const playerIds = Array.from(playerIdsSet);
  if (playerIds.length > 0) {
    // Batch .in() queries in chunks of 200 to stay within URL length limits
    for (let i = 0; i < playerIds.length; i += 200) {
      const chunk = playerIds.slice(i, i + 200);
      const { data: pChunk, error: pErr } = await supabase
        .from('players')
        .select('*')
        .in('id', chunk);
      if (pErr) throw new Error(`Failed to fetch players: ${pErr.message}`);
      players = players.concat(pChunk || []);
    }
  }

  onProgress('Fetching invitations & sponsors...', 82);
  const { data: invitations, error: invErr } = await supabase
    .from('invitations')
    .select('*')
    .eq('auction_id', auctionId)
    .order('created_at', { ascending: true });
  if (invErr) throw new Error(`Failed to fetch invitations: ${invErr.message}`);

  const { data: sponsors, error: sponErr } = await supabase
    .from('sponsors')
    .select('*')
    .eq('auction_id', auctionId)
    .order('sequence', { ascending: true });
  if (sponErr) throw new Error(`Failed to fetch sponsors: ${sponErr.message}`);

  // Collect unique image references
  const imageAssets = [];
  const urlToZipPath = new Map();

  const registerImage = (url, folder, baseName) => {
    if (!url || typeof url !== 'string' || !url.trim()) return '';
    const cleanUrl = url.trim();
    if (urlToZipPath.has(cleanUrl)) return urlToZipPath.get(cleanUrl);
    const ext = getExtFromUrlOrBlob(cleanUrl);
    const zipPath = `images/${folder}/${baseName}.${ext}`;
    urlToZipPath.set(cleanUrl, zipPath);
    imageAssets.push({ url: cleanUrl, folder, baseName, zipPath });
    return zipPath;
  };

  registerImage(auction.auction_logo, 'auction', 'auction_logo');
  registerImage(auction.qr_code_url, 'auction', 'payment_qr');
  (teams || []).forEach(t => registerImage(t.logo_url, 'teams', `team_${t.id}`));
  mergedOwners.forEach(o => registerImage(o.photo_url, 'owners', `owner_${o.id}`));
  (sponsors || []).forEach(s => registerImage(s.photo_url, 'sponsors', `sponsor_${s.id}`));
  players.forEach(p => {
    registerImage(p.photo_url, 'players', `player_${p.id}`);
    registerImage(p.aadhar_card_url, 'players', `aadhar_${p.id}`);
  });

  onProgress('Backup dataset ready.', 100);

  return {
    auction,
    teams: teams || [],
    owners: mergedOwners,
    teamOwners: mergedTeamOwners,
    players,
    auctionPlayers: auctionPlayers || [],
    invitations: invitations || [],
    sponsors: sponsors || [],
    imageAssets,
    urlToZipPath
  };
};

/**
 * Builds an 8-sheet XLSX workbook containing all auction data and readable helper columns.
 */
export const buildBackupWorkbook = (backupData) => {
  const {
    auction,
    teams,
    owners,
    teamOwners,
    players,
    auctionPlayers,
    invitations,
    sponsors,
    urlToZipPath
  } = backupData;

  const teamById = new Map(teams.map(t => [String(t.id), t]));
  const playerById = new Map(players.map(p => [String(p.id), p]));
  const ownerById = new Map(owners.map(o => [String(o.id), o]));

  const getZipPath = (url) => (url && urlToZipPath?.get(url.trim())) || '';

  const auctionRows = [{
    orig_id: auction.id,
    auction_name: safeStr(auction.auction_name),
    auction_code: safeStr(auction.auction_code),
    auction_date: safeStr(auction.auction_date),
    venue: safeStr(auction.venue),
    status: safeStr(auction.status || 'draft'),
    registration_type: safeStr(auction.registration_type || 'private'),
    per_player_fees: safeStr(auction.per_player_fees),
    number_of_teams: safeStr(auction.number_of_teams),
    number_of_icon: safeStr(auction.number_of_icon),
    number_of_owner: safeStr(auction.number_of_owner),
    base_price: safeStr(auction.base_price),
    max_budget: safeStr(auction.max_budget),
    max_players: safeStr(auction.max_players),
    ask_tshirt_details: !!auction.ask_tshirt_details,
    youtube_live_url: safeStr(auction.youtube_live_url),
    is_live_streaming: !!auction.is_live_streaming,
    is_separate_gender: !!auction.is_separate_gender,
    is_icon_paid: !!auction.is_icon_paid,
    auction_logo: safeStr(auction.auction_logo),
    auction_logo_file: getZipPath(auction.auction_logo),
    qr_code_url: safeStr(auction.qr_code_url),
    qr_code_file: getZipPath(auction.qr_code_url),
    backup_version: BACKUP_VERSION,
    exported_at: new Date().toISOString()
  }];

  const teamRows = teams.map(t => ({
    orig_id: t.id,
    team_name: safeStr(t.team_name),
    gender: safeStr(t.gender || 'Male'),
    logo_url: safeStr(t.logo_url),
    logo_file: getZipPath(t.logo_url),
    orig_captain_ap_id: safeStr(t.captain_id),
    orig_vice_captain_ap_id: safeStr(t.vice_captain_id)
  }));

  const ownerRows = owners.map(o => ({
    orig_id: o.id,
    orig_player_id: safeStr(o.player_id),
    owner_name: safeStr(o.owner_name),
    mobile_number: safeStr(o.mobile_number),
    email: safeStr(o.email),
    notes: safeStr(o.notes),
    photo_url: safeStr(o.photo_url),
    photo_file: getZipPath(o.photo_url)
  }));

  const teamOwnerRows = teamOwners.map(to => ({
    orig_id: to.id,
    orig_team_id: to.team_id,
    team_name: safeStr(teamById.get(String(to.team_id))?.team_name),
    orig_owner_id: to.owner_id,
    owner_name: safeStr(ownerById.get(String(to.owner_id))?.owner_name)
  }));

  const playerRows = players.map(p => ({
    orig_id: p.id,
    first_name: safeStr(p.first_name),
    last_name: safeStr(p.last_name),
    mobile: safeStr(p.mobile),
    email: safeStr(p.email),
    dob: safeStr(p.dob),
    area: safeStr(p.area),
    gender: safeStr(p.gender || 'Male'),
    player_role: safeStr(p.player_role),
    batting_style: safeStr(p.batting_style),
    bowling_style: safeStr(p.bowling_style),
    tshirt_name: safeStr(p.tshirt_name),
    tshirt_size: safeStr(p.tshirt_size),
    tshirt_number: safeStr(p.tshirt_number),
    photo_url: safeStr(p.photo_url),
    photo_file: getZipPath(p.photo_url),
    aadhar_card_url: safeStr(p.aadhar_card_url),
    aadhar_card_file: getZipPath(p.aadhar_card_url)
  }));

  const apRows = auctionPlayers.map(ap => {
    const p = playerById.get(String(ap.player_id));
    const t = ap.team_id ? teamById.get(String(ap.team_id)) : null;
    return {
      orig_id: ap.id,
      orig_player_id: ap.player_id,
      player_name: p ? `${p.first_name || ''} ${p.last_name || ''}`.trim() : '',
      player_mobile: safeStr(p?.mobile),
      player_number: safeStr(ap.player_number),
      approval_status: safeStr(ap.approval_status || 'approved'),
      is_captain: !!ap.is_captain,
      is_icon: !!ap.is_icon,
      is_owner: !!ap.is_owner,
      orig_team_id: safeStr(ap.team_id),
      team_name: safeStr(t?.team_name),
      orig_owner_team_id: safeStr(ap.owner_team_id),
      auction_status: safeStr(ap.auction_status),
      sold_price: ap.sold_price ?? 0,
      current_bid_price: ap.current_bid_price ?? 0,
      orig_current_bid_team_id: safeStr(ap.current_bid_team_id),
      previous_bid_price: ap.previous_bid_price ?? 0,
      orig_previous_bid_team_id: safeStr(ap.previous_bid_team_id)
    };
  });

  const invitationRows = invitations.map(inv => ({
    orig_id: inv.id,
    mobile: safeStr(inv.mobile),
    status: safeStr(inv.status || 'pending'),
    created_at: safeStr(inv.created_at)
  }));

  const sponsorRows = sponsors.map(s => ({
    orig_id: s.id,
    name: safeStr(s.name),
    number: safeStr(s.number),
    address: safeStr(s.address),
    sequence: s.sequence ?? 0,
    is_active: s.is_active !== false,
    photo_url: safeStr(s.photo_url),
    photo_file: getZipPath(s.photo_url)
  }));

  const wb = XLSX.utils.book_new();

  const appendSheet = (name, rows, emptyHeaders) => {
    const ws = rows.length > 0
      ? XLSX.utils.json_to_sheet(rows)
      : XLSX.utils.aoa_to_sheet([emptyHeaders]);
    const headers = rows.length > 0 ? Object.keys(rows[0]) : emptyHeaders;
    ws['!cols'] = headers.map(h => ({
      wch: Math.min(Math.max(h.length + 4, 14), 38)
    }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };

  appendSheet(SHEET_NAMES.AUCTION, auctionRows, ['auction_name', 'auction_code']);
  appendSheet(SHEET_NAMES.TEAMS, teamRows, ['orig_id', 'team_name', 'gender', 'logo_url', 'logo_file', 'orig_captain_ap_id', 'orig_vice_captain_ap_id']);
  appendSheet(SHEET_NAMES.OWNERS, ownerRows, ['orig_id', 'orig_player_id', 'owner_name', 'mobile_number', 'email', 'notes', 'photo_url', 'photo_file']);
  appendSheet(SHEET_NAMES.TEAM_OWNERS, teamOwnerRows, ['orig_id', 'orig_team_id', 'team_name', 'orig_owner_id', 'owner_name']);
  appendSheet(SHEET_NAMES.PLAYERS, playerRows, ['orig_id', 'first_name', 'last_name', 'mobile', 'email', 'dob', 'area', 'gender', 'player_role', 'batting_style', 'bowling_style', 'tshirt_name', 'tshirt_size', 'tshirt_number', 'photo_url', 'photo_file', 'aadhar_card_url', 'aadhar_card_file']);
  appendSheet(SHEET_NAMES.AUCTION_PLAYERS, apRows, ['orig_id', 'orig_player_id', 'player_name', 'player_mobile', 'player_number', 'approval_status', 'is_captain', 'is_icon', 'is_owner', 'orig_team_id', 'team_name', 'orig_owner_team_id', 'auction_status', 'sold_price', 'current_bid_price', 'orig_current_bid_team_id', 'previous_bid_price', 'orig_previous_bid_team_id']);
  appendSheet(SHEET_NAMES.INVITATIONS, invitationRows, ['orig_id', 'mobile', 'status', 'created_at']);
  appendSheet(SHEET_NAMES.SPONSORS, sponsorRows, ['orig_id', 'name', 'number', 'address', 'sequence', 'is_active', 'photo_url', 'photo_file']);

  return wb;
};

const triggerDownloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

/**
 * Exports all auction data as a multi-sheet .xlsx file (read-only).
 */
export const exportAuctionToExcel = async (auctionId, onProgress = () => {}) => {
  const backupData = await fetchAuctionBackupData(auctionId, (msg, pct) => onProgress(msg, Math.round(pct * 0.7)));
  onProgress('Building Excel workbook...', 85);
  const wb = buildBackupWorkbook(backupData);
  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeFilenamePart(backupData.auction.auction_name)}_${sanitizeFilenamePart(backupData.auction.auction_code)}_Backup_${dateTag}.xlsx`;

  const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  triggerDownloadBlob(blob, filename);
  onProgress('Excel backup downloaded!', 100);

  return {
    filename,
    counts: {
      teams: backupData.teams.length,
      owners: backupData.owners.length,
      players: backupData.players.length,
      invitations: backupData.invitations.length,
      sponsors: backupData.sponsors.length,
      images: backupData.imageAssets.length
    }
  };
};

/**
 * Exports all auction data (.xlsx) + all Cloudinary image files inside one .zip archive (read-only).
 */
export const exportAuctionToZip = async (auctionId, onProgress = () => {}) => {
  const backupData = await fetchAuctionBackupData(auctionId, (msg, pct) => onProgress(msg, Math.round(pct * 0.3)));

  onProgress('Generating Excel workbook...', 35);
  const wb = buildBackupWorkbook(backupData);
  const xlsxBytes = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });

  const zip = new JSZip();
  zip.file('backup.xlsx', xlsxBytes);

  const imageAssets = backupData.imageAssets;
  const failedImages = [];
  let downloadedImages = 0;

  if (imageAssets.length > 0) {
    const batchSize = 5;
    for (let i = 0; i < imageAssets.length; i += batchSize) {
      const batch = imageAssets.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (asset) => {
          try {
            const resp = await fetch(asset.url, { mode: 'cors' });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const blob = await resp.blob();
            zip.file(asset.zipPath, blob);
            downloadedImages++;
          } catch (err) {
            console.warn(`Could not download image ${asset.url}:`, err);
            failedImages.push(asset.url);
          }
        })
      );
      const pct = 35 + Math.round(((i + batch.length) / imageAssets.length) * 50);
      onProgress(`Downloading images (${Math.min(i + batch.length, imageAssets.length)}/${imageAssets.length})...`, pct);
    }
  }

  zip.file(
    'backup_meta.json',
    JSON.stringify(
      {
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        auctionName: backupData.auction.auction_name,
        auctionCode: backupData.auction.auction_code,
        counts: {
          teams: backupData.teams.length,
          owners: backupData.owners.length,
          teamOwners: backupData.teamOwners.length,
          players: backupData.players.length,
          auctionPlayers: backupData.auctionPlayers.length,
          invitations: backupData.invitations.length,
          sponsors: backupData.sponsors.length,
          totalImages: imageAssets.length,
          downloadedImages,
          failedImagesCount: failedImages.length
        }
      },
      null,
      2
    )
  );

  onProgress('Compressing ZIP archive...', 90);
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeFilenamePart(backupData.auction.auction_name)}_${sanitizeFilenamePart(backupData.auction.auction_code)}_Full_Backup_${dateTag}.zip`;
  triggerDownloadBlob(zipBlob, filename);

  onProgress('Full ZIP backup downloaded!', 100);
  return {
    filename,
    downloadedImages,
    failedImages,
    counts: {
      teams: backupData.teams.length,
      owners: backupData.owners.length,
      players: backupData.players.length,
      invitations: backupData.invitations.length,
      sponsors: backupData.sponsors.length,
      images: imageAssets.length
    }
  };
};

/**
 * Parses an uploaded .xlsx or .zip backup file into structured sheets + optional ZIP image map.
 */
export const parseBackupFile = async (file) => {
  if (!file) throw new Error('Please choose a backup (.xlsx or .zip) file.');

  const fileNameLower = file.name.toLowerCase();
  let workbook = null;
  const zipImageFiles = new Map();
  let fileType = 'xlsx';

  if (fileNameLower.endsWith('.zip')) {
    fileType = 'zip';
    const zip = await JSZip.loadAsync(file);

    const xlsxEntryName = Object.keys(zip.files).find(
      name => !zip.files[name].dir && name.toLowerCase().endsWith('.xlsx')
    );
    if (!xlsxEntryName) {
      throw new Error('Invalid backup ZIP: no .xlsx file found inside archive.');
    }

    const xlsxBuffer = await zip.files[xlsxEntryName].async('arraybuffer');
    workbook = XLSX.read(xlsxBuffer, { type: 'array' });

    Object.keys(zip.files).forEach((name) => {
      const entry = zip.files[name];
      if (!entry.dir && name.startsWith('images/')) {
        zipImageFiles.set(name, entry);
      }
    });
  } else if (fileNameLower.endsWith('.xlsx') || fileNameLower.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(buffer, { type: 'array' });
  } else {
    throw new Error('Unsupported file format. Please upload a .xlsx or .zip backup file.');
  }

  const readSheet = (sheetName) => {
    const ws = workbook.Sheets[sheetName];
    if (!ws) return [];
    return XLSX.utils.sheet_to_json(ws, { defval: '' });
  };

  const auctionRows = readSheet(SHEET_NAMES.AUCTION);
  if (auctionRows.length === 0) {
    throw new Error(`Invalid backup file: "${SHEET_NAMES.AUCTION}" sheet is missing or empty.`);
  }

  const sheets = {
    auction: auctionRows[0],
    teams: readSheet(SHEET_NAMES.TEAMS),
    owners: readSheet(SHEET_NAMES.OWNERS),
    teamOwners: readSheet(SHEET_NAMES.TEAM_OWNERS),
    players: readSheet(SHEET_NAMES.PLAYERS),
    auctionPlayers: readSheet(SHEET_NAMES.AUCTION_PLAYERS),
    invitations: readSheet(SHEET_NAMES.INVITATIONS),
    sponsors: readSheet(SHEET_NAMES.SPONSORS)
  };

  return {
    fileName: file.name,
    fileType,
    sheets,
    zipImageFiles,
    imageCountInZip: zipImageFiles.size
  };
};

/**
 * Checks whether an auction_code already exists in Supabase.
 */
export const checkAuctionCodeExists = async (auctionCode) => {
  const cleanCode = String(auctionCode || '').trim();
  if (!cleanCode) return null;
  const { data, error } = await supabase
    .from('auctions')
    .select('id, auction_name, auction_code')
    .eq('auction_code', cleanCode)
    .maybeSingle();
  if (error) throw error;
  return data || null;
};

/**
 * Imports/Restores a parsed backup (.xlsx or .zip) as a new tournament in Supabase,
 * remapping all foreign keys and optionally re-uploading ZIP images to Cloudinary.
 */
export const importAuctionFromBackup = async (parsedBackup, options = {}, onProgress = () => {}) => {
  const {
    targetAuctionName,
    targetAuctionCode,
    targetStatus,
    importMode = 'restore', // 'restore' | 'clone'
    keepRetainedRoles = false,
    includeInvitations = true,
    reuploadZipImages = true
  } = options;

  const cleanName = String(targetAuctionName || '').trim();
  const cleanCode = String(targetAuctionCode || '').trim();

  if (!cleanName) throw new Error('Auction Name is required.');
  if (!cleanCode) throw new Error('Auction Code is required.');

  onProgress('Checking auction code uniqueness...', 4);
  const existing = await checkAuctionCodeExists(cleanCode);
  if (existing) {
    throw new Error(`Auction code "${cleanCode}" already exists ("${existing.auction_name}"). Please enter a new unique auction code.`);
  }

  const { sheets, zipImageFiles } = parsedBackup;
  const srcAuction = sheets.auction;
  const isClone = importMode === 'clone';

  // 1. Resolve image URLs (re-upload from ZIP if available & enabled)
  const resolvedUrlCache = new Map();
  let uploadedImagesCount = 0;
  const imageWarnings = [];

  const zipPathsToUpload = new Set();
  if (reuploadZipImages && zipImageFiles && zipImageFiles.size > 0) {
    const collectPath = (zipPath) => {
      if (zipPath && zipImageFiles.has(zipPath)) {
        zipPathsToUpload.add(zipPath);
      }
    };
    collectPath(srcAuction.auction_logo_file);
    collectPath(srcAuction.qr_code_file);
    sheets.teams.forEach(t => collectPath(t.logo_file));
    sheets.owners.forEach(o => collectPath(o.photo_file));
    sheets.sponsors.forEach(s => collectPath(s.photo_file));
    sheets.players.forEach(p => {
      collectPath(p.photo_file);
      collectPath(p.aadhar_card_file);
    });
  }

  const pathsArr = Array.from(zipPathsToUpload);
  if (pathsArr.length > 0) {
    const batchSize = 3;
    for (let i = 0; i < pathsArr.length; i += batchSize) {
      const batch = pathsArr.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (zipPath) => {
          try {
            const entry = zipImageFiles.get(zipPath);
            const blob = await entry.async('blob');
            const fileName = zipPath.split('/').pop() || 'image.jpg';
            const fileObj = new File([blob], fileName, { type: blob.type || 'image/jpeg' });
            const newUrl = await uploadToCloudinary(fileObj);
            resolvedUrlCache.set(zipPath, newUrl);
            uploadedImagesCount++;
          } catch (err) {
            console.warn(`Failed to upload ${zipPath} to Cloudinary:`, err);
            imageWarnings.push(`Image upload failed (${zipPath}): ${err.message}`);
          }
        })
      );
      const pct = 6 + Math.round(((i + batch.length) / pathsArr.length) * 34);
      onProgress(`Uploading backed-up images to Cloudinary (${Math.min(i + batch.length, pathsArr.length)}/${pathsArr.length})...`, pct);
    }
  }

  const resolveMediaUrl = (origUrl, zipPath) => {
    if (zipPath && resolvedUrlCache.has(zipPath)) {
      return resolvedUrlCache.get(zipPath);
    }
    return toNullableStr(origUrl);
  };

  let createdAuctionId = null;

  try {
    // 2. Insert Auction
    onProgress('Creating auction record...', 44);
    const auctionPayload = {
      auction_name: cleanName,
      auction_code: cleanCode,
      auction_date: toNullableStr(srcAuction.auction_date),
      venue: toNullableStr(srcAuction.venue),
      status: toNullableStr(targetStatus) || (isClone ? 'draft' : toNullableStr(srcAuction.status) || 'draft'),
      registration_type: toNullableStr(srcAuction.registration_type) || 'private',
      per_player_fees: toNullableNum(srcAuction.per_player_fees),
      number_of_teams: toNullableNum(srcAuction.number_of_teams),
      number_of_icon: toNullableNum(srcAuction.number_of_icon),
      number_of_owner: toNullableNum(srcAuction.number_of_owner),
      base_price: toNullableNum(srcAuction.base_price),
      max_budget: toNullableNum(srcAuction.max_budget),
      max_players: toNullableNum(srcAuction.max_players),
      ask_tshirt_details: toBool(srcAuction.ask_tshirt_details),
      youtube_live_url: toNullableStr(srcAuction.youtube_live_url),
      is_live_streaming: toBool(srcAuction.is_live_streaming),
      is_separate_gender: toBool(srcAuction.is_separate_gender),
      is_icon_paid: toBool(srcAuction.is_icon_paid),
      auction_logo: resolveMediaUrl(srcAuction.auction_logo, srcAuction.auction_logo_file),
      qr_code_url: resolveMediaUrl(srcAuction.qr_code_url, srcAuction.qr_code_file)
    };

    const { data: newAuction, error: auctionErr } = await supabase
      .from('auctions')
      .insert([auctionPayload])
      .select()
      .single();
    if (auctionErr) throw new Error(`Failed to create auction: ${auctionErr.message}`);
    createdAuctionId = newAuction.id;

    // 3. Insert Teams & build old->new ID map
    onProgress(`Importing ${sheets.teams.length} teams...`, 52);
    const teamIdMap = new Map();
    const teamNameToNewId = new Map();
    const insertedTeamsList = [];

    for (const t of sheets.teams) {
      if (!String(t.team_name || '').trim()) continue;
      const { data: newTeam, error: tErr } = await supabase
        .from('auction_teams')
        .insert([{
          auction_id: createdAuctionId,
          team_name: String(t.team_name).trim(),
          gender: toNullableStr(t.gender) || 'Male',
          logo_url: resolveMediaUrl(t.logo_url, t.logo_file)
        }])
        .select()
        .single();
      if (tErr) throw new Error(`Failed to import team "${t.team_name}": ${tErr.message}`);

      if (t.orig_id !== '' && t.orig_id !== undefined && t.orig_id !== null) {
        teamIdMap.set(String(t.orig_id), newTeam.id);
      }
      teamNameToNewId.set(String(t.team_name).trim().toLowerCase(), newTeam.id);
      insertedTeamsList.push({ src: t, newTeam });
    }

    const mapTeamId = (origId, fallbackName = '') => {
      if (origId !== '' && origId !== undefined && origId !== null && teamIdMap.has(String(origId))) {
        return teamIdMap.get(String(origId));
      }
      const key = String(fallbackName || '').trim().toLowerCase();
      if (key && teamNameToNewId.has(key)) {
        return teamNameToNewId.get(key);
      }
      return null;
    };

    // 4. Insert Players & build old->new ID map
    onProgress(`Importing ${sheets.players.length} players...`, 64);
    const playerIdMap = new Map();
    const playerMobileToNewId = new Map();

    for (let i = 0; i < sheets.players.length; i++) {
      const p = sheets.players[i];
      if (!String(p.first_name || '').trim() && !String(p.last_name || '').trim()) continue;

      const playerPayload = {
        first_name: String(p.first_name || '').trim(),
        last_name: String(p.last_name || '').trim(),
        mobile: toNullableStr(p.mobile) || '',
        email: toNullableStr(p.email),
        dob: toNullableStr(p.dob),
        area: toNullableStr(p.area),
        gender: toNullableStr(p.gender) || 'Male',
        player_role: toNullableStr(p.player_role),
        batting_style: toNullableStr(p.batting_style),
        bowling_style: toNullableStr(p.bowling_style),
        tshirt_name: toNullableStr(p.tshirt_name),
        tshirt_size: toNullableStr(p.tshirt_size),
        tshirt_number: toNullableStr(p.tshirt_number),
        photo_url: resolveMediaUrl(p.photo_url, p.photo_file),
        aadhar_card_url: resolveMediaUrl(p.aadhar_card_url, p.aadhar_card_file)
      };

      const { data: newPlayer, error: pErr } = await supabase
        .from('players')
        .insert([playerPayload])
        .select('id')
        .single();
      if (pErr) throw new Error(`Failed to import player "${playerPayload.first_name} ${playerPayload.last_name}": ${pErr.message}`);

      if (p.orig_id !== '' && p.orig_id !== undefined && p.orig_id !== null) {
        playerIdMap.set(String(p.orig_id), newPlayer.id);
      }
      const normMob = normalizeMobile(playerPayload.mobile);
      if (normMob) {
        playerMobileToNewId.set(normMob, newPlayer.id);
      }
    }

    const mapPlayerId = (origId, fallbackMobile = '') => {
      if (origId !== '' && origId !== undefined && origId !== null && playerIdMap.has(String(origId))) {
        return playerIdMap.get(String(origId));
      }
      const norm = normalizeMobile(fallbackMobile);
      if (norm && playerMobileToNewId.has(norm)) {
        return playerMobileToNewId.get(norm);
      }
      return null;
    };

    // 5. Insert Auction Players
    onProgress(`Linking ${sheets.auctionPlayers.length} auction players...`, 78);
    const apIdMap = new Map();
    let supportsOwnerTeamId = true;
    let importedApCount = 0;

    for (const ap of sheets.auctionPlayers) {
      const mappedPlayerId = mapPlayerId(ap.orig_player_id, ap.player_mobile);
      if (!mappedPlayerId) continue;

      const isCaptain = (!isClone || keepRetainedRoles) ? toBool(ap.is_captain) : false;
      const isIcon = (!isClone || keepRetainedRoles) ? toBool(ap.is_icon) : false;
      const isOwner = (!isClone || keepRetainedRoles) ? toBool(ap.is_owner) : false;

      const mappedTeamId = (!isClone || (keepRetainedRoles && (isCaptain || isIcon)))
        ? mapTeamId(ap.orig_team_id, ap.team_name)
        : null;
      const mappedOwnerTeamId = (!isClone || (keepRetainedRoles && isOwner))
        ? mapTeamId(ap.orig_owner_team_id)
        : null;

      const baseApPayload = {
        auction_id: createdAuctionId,
        player_id: mappedPlayerId,
        approval_status: toNullableStr(ap.approval_status) || 'approved',
        player_number: toNullableNum(ap.player_number),
        is_captain: isCaptain,
        is_icon: isIcon,
        is_owner: isOwner,
        team_id: mappedTeamId,
        auction_status: isClone
          ? (keepRetainedRoles && (isCaptain || isIcon) ? null : 'pending')
          : toNullableStr(ap.auction_status),
        sold_price: isClone ? 0 : (toNullableNum(ap.sold_price) ?? 0),
        current_bid_price: isClone ? 0 : (toNullableNum(ap.current_bid_price) ?? 0),
        current_bid_team_id: isClone ? null : mapTeamId(ap.orig_current_bid_team_id),
        previous_bid_price: isClone ? 0 : (toNullableNum(ap.previous_bid_price) ?? 0),
        previous_bid_team_id: isClone
          ? (keepRetainedRoles && isOwner ? mappedOwnerTeamId : null)
          : mapTeamId(ap.orig_previous_bid_team_id)
      };

      let insertedAp = null;
      if (supportsOwnerTeamId) {
        const res = await supabase
          .from('auction_players')
          .insert([{ ...baseApPayload, owner_team_id: mappedOwnerTeamId }])
          .select('id')
          .single();

        if (res.error && res.error.code === 'PGRST204') {
          supportsOwnerTeamId = false;
        } else if (res.error) {
          throw new Error(`Failed to link auction player: ${res.error.message}`);
        } else {
          insertedAp = res.data;
        }
      }

      if (!insertedAp) {
        const res2 = await supabase
          .from('auction_players')
          .insert([baseApPayload])
          .select('id')
          .single();
        if (res2.error) throw new Error(`Failed to link auction player: ${res2.error.message}`);
        insertedAp = res2.data;
      }

      if (ap.orig_id !== '' && ap.orig_id !== undefined && ap.orig_id !== null) {
        apIdMap.set(String(ap.orig_id), insertedAp.id);
      }
      importedApCount++;
    }

    // 6. Remap Team Captain / Vice-Captain references
    if (!isClone || keepRetainedRoles) {
      for (const { src, newTeam } of insertedTeamsList) {
        const capId = src.orig_captain_ap_id ? apIdMap.get(String(src.orig_captain_ap_id)) : null;
        const vcId = src.orig_vice_captain_ap_id ? apIdMap.get(String(src.orig_vice_captain_ap_id)) : null;
        if (capId || vcId) {
          await supabase
            .from('auction_teams')
            .update({
              ...(capId ? { captain_id: capId } : {}),
              ...(vcId ? { vice_captain_id: vcId } : {})
            })
            .eq('id', newTeam.id);
        }
      }
    }

    // 7. Insert Owners & Team Owners
    onProgress(`Importing ${sheets.owners.length} owners...`, 86);
    const ownerIdMap = new Map();
    const ownerNameToNewId = new Map();

    for (const o of sheets.owners) {
      if (!String(o.owner_name || '').trim()) continue;
      const { data: newOwner, error: oErr } = await supabase
        .from('owners')
        .insert([{
          auction_id: createdAuctionId,
          player_id: mapPlayerId(o.orig_player_id),
          owner_name: String(o.owner_name).trim(),
          mobile_number: toNullableStr(o.mobile_number),
          email: toNullableStr(o.email),
          notes: toNullableStr(o.notes),
          photo_url: resolveMediaUrl(o.photo_url, o.photo_file)
        }])
        .select('id')
        .single();
      if (oErr) throw new Error(`Failed to import owner "${o.owner_name}": ${oErr.message}`);

      if (o.orig_id !== '' && o.orig_id !== undefined && o.orig_id !== null) {
        ownerIdMap.set(String(o.orig_id), newOwner.id);
      }
      ownerNameToNewId.set(String(o.owner_name).trim().toLowerCase(), newOwner.id);
    }

    let importedTeamOwners = 0;
    for (const to of sheets.teamOwners) {
      const mappedTeamId = mapTeamId(to.orig_team_id, to.team_name);
      const mappedOwnerId = (to.orig_owner_id !== '' && ownerIdMap.has(String(to.orig_owner_id)))
        ? ownerIdMap.get(String(to.orig_owner_id))
        : ownerNameToNewId.get(String(to.owner_name || '').trim().toLowerCase()) || null;

      if (mappedTeamId && mappedOwnerId) {
        const { error: toErr } = await supabase
          .from('team_owners')
          .insert([{
            auction_id: createdAuctionId,
            team_id: mappedTeamId,
            owner_id: mappedOwnerId
          }]);
        if (toErr) throw new Error(`Failed to link team owner: ${toErr.message}`);
        importedTeamOwners++;
      }
    }

    // 8. Insert Sponsors
    onProgress(`Importing ${sheets.sponsors.length} sponsors...`, 92);
    let importedSponsors = 0;
    for (const s of sheets.sponsors) {
      if (!String(s.name || '').trim()) continue;
      const { error: sErr } = await supabase
        .from('sponsors')
        .insert([{
          auction_id: createdAuctionId,
          name: String(s.name).trim(),
          number: toNullableStr(s.number),
          address: toNullableStr(s.address),
          sequence: toNullableNum(s.sequence) ?? 0,
          is_active: s.is_active === '' ? true : toBool(s.is_active),
          photo_url: resolveMediaUrl(s.photo_url, s.photo_file)
        }]);
      if (sErr) throw new Error(`Failed to import sponsor "${s.name}": ${sErr.message}`);
      importedSponsors++;
    }

    // 9. Insert Invitations
    let importedInvitations = 0;
    if (!isClone || includeInvitations) {
      onProgress(`Importing ${sheets.invitations.length} invitations...`, 96);
      const invRowsToInsert = sheets.invitations
        .filter(inv => String(inv.mobile || '').trim())
        .map(inv => ({
          auction_id: createdAuctionId,
          mobile: String(inv.mobile).trim(),
          status: isClone ? 'pending' : (toNullableStr(inv.status) || 'pending')
        }));

      for (let i = 0; i < invRowsToInsert.length; i += 200) {
        const chunk = invRowsToInsert.slice(i, i + 200);
        const { error: invErr } = await supabase.from('invitations').insert(chunk);
        if (invErr) throw new Error(`Failed to import invitations: ${invErr.message}`);
        importedInvitations += chunk.length;
      }
    }

    onProgress('Backup import completed!', 100);
    return {
      auction: newAuction,
      counts: {
        teams: insertedTeamsList.length,
        owners: ownerIdMap.size,
        teamOwners: importedTeamOwners,
        players: playerIdMap.size,
        auctionPlayers: importedApCount,
        sponsors: importedSponsors,
        invitations: importedInvitations,
        uploadedImages: uploadedImagesCount
      },
      warnings: imageWarnings
    };
  } catch (err) {
    // Roll back partially created DB records if import fails mid-way (does not touch other auctions)
    if (createdAuctionId) {
      try {
        await supabase.from('team_owners').delete().eq('auction_id', createdAuctionId);
        await supabase.from('owners').delete().eq('auction_id', createdAuctionId);
        await supabase.from('auction_players').delete().eq('auction_id', createdAuctionId);
        await supabase.from('sponsors').delete().eq('auction_id', createdAuctionId);
        await supabase.from('invitations').delete().eq('auction_id', createdAuctionId);
        await supabase.from('auction_teams').delete().eq('auction_id', createdAuctionId);
        await supabase.from('auctions').delete().eq('id', createdAuctionId);
      } catch (rollbackErr) {
        console.error('Rollback cleanup failed after import error:', rollbackErr);
      }
    }
    throw err;
  }
};
