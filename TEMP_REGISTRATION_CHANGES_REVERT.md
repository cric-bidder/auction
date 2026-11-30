# Temporary Player Registration, Listing, Projector & PDF Changes — Revert Guide

All temporary changes made for the current auctions are tagged in code with `[TEMP-AUCTION-CHANGE]`.
You can find every modified spot by searching the codebase for `[TEMP-AUCTION-CHANGE]`.

---

## Summary of Changes

1. **Email address field**: Hidden on both `/register` and `/admin-players` forms.
2. **Date of Birth**: Made required (label updated to `Date of Birth *`, HTML `required` attribute added, and submit validation added) on both forms.
3. **Gender field**: Hidden on both forms and defaulted to `'Male'` (when editing an existing player on `/admin-players`, existing gender is preserved if set, otherwise `'Male'`).
4. **Area label**: Changed from `Area / Village / City` (on `/register`) and `Area / City` (on `/admin-players`) to `Village / Gaam`.
5. **T-Shirt Print Name & T-Shirt Number**: Hidden on both forms (`T-Shirt Size` remains visible).
6. **Address (`Village / Gaam`) required**: Made required (label updated to `Village / Gaam *`, HTML `required` attribute added, and submit validation added) on both forms.
7. **T-Shirt Size required (`/admin-players`)**: Made required (label updated to `T-Shirt Size *`, HTML `required` attribute added, and submit validation added).
8. **Player Photo required (`/admin-players`)**: Made required when adding (or editing without an existing photo) via `required={!editingPlayer?.photo_url}` and submit validation `if (!formData.photo && !editingPlayer?.photo_url)`.
9. **Show Player Age**: Added `Age` display in player listing (`PlayerCard.jsx` for `/players` & `/all-players`, and `/admin-players` table), all 8 layouts of `/live-auction-projector`, and `Approved` / `All Registered` PDF downloads.
10. **Show Village / Gaam**: Added `Village / Gaam` display in all 8 layouts of `/live-auction-projector`, in `Approved` / `All Registered` PDF downloads, and in Player Slides PDF.

---

## 1. Player Self-Registration Form (`/register`)

**File:** `src/pages/RegistrationPage.jsx`

| # | Change | Lines | Current Code | Original Code (To Revert) |
|---|--------|-------|--------------|---------------------------|
| 3 | Default Gender to `'Male'` in initial `formData` | Lines 28–29 | `gender: 'Male'` | `gender: ''` |
| 2 | Require DOB in `handleSubmit` | Lines 235–238 | `if (!formData.dob) { throw new Error("Date of Birth is required."); }` | Remove this `if` block |
| 6 | Require Address (`Village / Gaam`) in `handleSubmit` | Lines 240–243 | `if (!formData.area \|\| !formData.area.trim()) { throw new Error("Village / Gaam is required."); }` | Remove this `if` block |
| 3 | Fallback Gender to `'Male'` in `playerPayload` | Lines 267–268 | `gender: formData.gender \|\| 'Male',` | `gender: formData.gender \|\| null,` |
| 1 | Hide Email address input | Lines 632–637 | Commented out with `{/* [TEMP-AUCTION-CHANGE] #1 ... */}` | Uncomment `<div className="form-group">...Email address...</div>` |
| 2 | Date of Birth required in JSX | Lines 638–642 | `<label className="form-label">Date of Birth *</label>` and `<input required type="date" ... />` | Remove `*` from label and `required` from `<input>` |
| 3 | Hide Gender select in JSX | Lines 643–652 | Commented out with `{/* [TEMP-AUCTION-CHANGE] #3 ... */}` | Uncomment `<div className="form-group">...Gender *...</div>` |
| 4, 6 | Change Area label & make required | Lines 658–660 | `<label className="form-label">Village / Gaam *</label>` and `<input required type="text" name="area" ... />` | `<label className="form-label">Area / Village / City</label>` and remove `required` from `<input>` |
| 5 | Hide T-Shirt Print Name & T-Shirt Number | Lines 702–708 & 717–722 | Commented out with `{/* [TEMP-AUCTION-CHANGE] #5 ... */}` | Uncomment both `<div className="form-group">` blocks |

---

## 2. Admin Player Management Form & Table (`/admin-players`)

**File:** `src/pages/AdminPlayersPage.jsx`

| # | Change | Lines | Current Code | Original Code (To Revert) |
|---|--------|-------|--------------|---------------------------|
| 9 | Import `calculateAge` | Lines 11–12 | `import { calculateAge } from '../utils/auctionUtils';` | Remove import |
| 3 | Default Gender to `'Male'` in `initialFormState` | Lines 65–66 | `gender: 'Male'` | `gender: ''` |
| 3 | Fallback Gender to `'Male'` in `handleEditClick` | Lines 337–338 | `gender: p.gender \|\| 'Male'` | `gender: p.gender \|\| ''` |
| 2 | Require DOB in `handleFormSubmit` | Lines 392–393 | `if (!formData.dob) throw new Error("Date of Birth is required.");` | Remove this line |
| 6 | Require Address (`Village / Gaam`) in `handleFormSubmit` | Lines 394–395 | `if (!formData.area \|\| !formData.area.trim()) throw new Error("Village / Gaam is required.");` | Remove this line |
| 7 | Require T-Shirt Size in `handleFormSubmit` | Lines 396–397 | `if (!formData.tshirt_size) throw new Error("T-Shirt Size is required.");` | Remove this line |
| 8 | Require Player Photo in `handleFormSubmit` | Lines 398–399 | `if (!formData.photo && !editingPlayer?.photo_url) throw new Error("Player Photo is required.");` | Remove this line |
| 3 | Fallback Gender to `'Male'` in `playerPayload` | Lines 436–437 | `gender: formData.gender \|\| 'Male',` | `gender: formData.gender \|\| null,` |
| 1 | Hide Email input | Lines 805–810 | Commented out with `{/* [TEMP-AUCTION-CHANGE] #1 ... */}` | Uncomment `<div className="form-group">...Email...</div>` |
| 2 | Date of Birth required in JSX | Lines 811–815 | `<label className="form-label">Date of Birth *</label>` and `<input required type="date" ... />` | Remove `*` from label and `required` from `<input>` |
| 3 | Hide Gender select in JSX | Lines 816–825 | Commented out with `{/* [TEMP-AUCTION-CHANGE] #3 ... */}` | Uncomment `<div className="form-group">...Gender *...</div>` |
| 4, 6 | Change Area label & make required | Lines 827–829 | `<label className="form-label">Village / Gaam *</label>` and `<input required type="text" name="area" ... />` | `<label className="form-label">Area / City</label>` and remove `required` from `<input>` |
| 5 | Hide T-Shirt Print Name | Lines 869–874 | Commented out with `{/* [TEMP-AUCTION-CHANGE] #5 ... */}` | Uncomment `<div className="form-group">...T-Shirt Print Name...</div>` |
| 7 | T-Shirt Size required in JSX | Lines 875–884 | `<label className="form-label">T-Shirt Size *</label>` and `<select required name="tshirt_size" ...>` | Remove `*` from label and `required` from `<select>` |
| 5 | Hide T-Shirt Number | Lines 885–890 | Commented out with `{/* [TEMP-AUCTION-CHANGE] #5 ... */}` | Uncomment `<div className="form-group">...T-Shirt Number...</div>` |
| 8 | Player Photo required in JSX | Lines 895–899 | `<label className="form-label">Player Photo * ...</label>` and `<input required={!editingPlayer?.photo_url} type="file" ... />` | Remove `*` from label and `required={!editingPlayer?.photo_url}` from `<input>` |
| 9 | Age column in players table | Lines 1055–1056 & 1116–1122 | Added `<th>Age</th>` and `<td>` displaying `calculateAge(p.dob)` | Remove `<th>Age</th>` and its `<td>` |

---

## 3. Shared Age Helper

**File:** `src/utils/auctionUtils.js`

| # | Change | Lines | Current Code | Original Code (To Revert) |
|---|--------|-------|--------------|---------------------------|
| 9 | Added `calculateAge(dob)` helper | Lines 72–84 | `export const calculateAge = (dob) => ...` | Remove `calculateAge` export once callers no longer import it |

---

## 4. Player Listing Cards (`/players` & `/all-players`)

**File:** `src/components/PlayerCard.jsx`

| # | Change | Lines | Current Code | Original Code (To Revert) |
|---|--------|-------|--------------|---------------------------|
| 9 | Import & compute `age` | Lines 4–5 & 10–11 | `import { calculateAge } ...` and `const age = calculateAge(player.dob);` | Remove import and `age` variable |
| 9 | Show Age in list view | Lines 60–64 | Added `Age` block before `Batting` | Remove `Age` block |
| 9 | Show Age in grid view | Lines 134–138 | Added `Age` row before `Batting` | Remove `Age` row |

---

## 5. Live Projector View (`/live-auction-projector`)

**File:** `src/pages/LiveAuctionProjectorPage.jsx`

| # | Change | Lines | Current Code | Original Code (To Revert) |
|---|--------|-------|--------------|---------------------------|
| 9 | Import `calculateAge` | Lines 8–9 | `import { calculateAge } from '../utils/auctionUtils';` | Remove import |
| 9, 10 | Compute `activePlayerAgeLabel` & `activePlayerVillage` | Lines 927–930 | `activePlayerAge`, `activePlayerAgeLabel`, `activePlayerVillage` | Remove variables |
| 9, 10 | `center_spotlight` layout | Lines 1321–1327 | Added `Age` and `Village / Gaam` pills | Remove both `<span>` pills |
| 9, 10 | `tactical_monitor` layout | Lines 1463–1466 | Appended `Age` and `Village / Gaam` to player subtitle | Remove `• Age: ... • Village / Gaam: ...` |
| 9, 10 | `cinematic_wide` layout | Lines 1557–1563 | Added `🎂 Age` and `📍 Village / Gaam` pills | Remove both `<span>` pills |
| 9, 10 | `tv_broadcast_bar` layout | Lines 1665–1668 | Appended `Age` and `Village / Gaam` to lower-third bar | Remove `• Age: ... • Village / Gaam: ...` |
| 9, 10 | `leaderboard_deck` layout | Lines 1771–1774 | Added `Age` and `Village / Gaam` in metadata strip | Remove `Age` & `Village / Gaam` spans and restore `flexWrap` if desired |
| 9, 10 | `compact_arena` layout | Lines 1858–1861 | Added `Age` & `Village / Gaam` line under role | Remove `<div>` block |
| 9, 10 | `sponsor_showcase` layout | Lines 1989–1993 | Added `Age` & `Village / Gaam` alongside Batting/Bowling | Remove `Age` & `Village / Gaam` spans |
| 9, 10 | `classic_split` layout | Lines 2423–2430 | Added `Age` & `Village / Gaam` row below Batting/Bowling | Remove `<div>` block |

---

## 6. Approved & All Players PDF Downloads (and Slides PDF)

**File:** `src/services/pdfGenerator.js`

| # | Change | Lines | Current Code | Original Code (To Revert) |
|---|--------|-------|--------------|---------------------------|
| 9 | Import `calculateAge` | Lines 5–6 | `import { calculateAge } from '../utils/auctionUtils';` | Remove import |
| 9, 10 | Add `"Age"` and `"Village / Gaam"` to `generatePlayersListPDF` | Lines 456–625 | 9-column `tableColumn` (`["Photo", "Player No.", "Name", "Age", "Village / Gaam", "Role", "Batting", "Bowling", "Tag"]`), `buildPlayerRow`, `fontSize: 8.5`, `cellPadding: 2.5`, updated `columnStyles`, and Tag `didDrawCell` index `8` (ungrouped & grouped) | Restore 7-column `tableColumn` (`["Photo", "Player No.", "Name", "Role", "Batting", "Bowling", "Tag"]`), `fontSize: 9`, `cellPadding: 3`, original `columnStyles` (`0: 20, 1: 22, 6: 28`), and Tag index `6` |
| 10 | Show `VILLAGE / GAAM` in `generatePlayerSlidesPDF` | Lines 778–799 | Show `VILLAGE / GAAM` in `col2` and `T-SHIRT SIZE` below when present | Restore `T-SHIRT DETAILS` in `col2` and inline age calculation |

---

## Quick Revert Checklist

1. Search for `[TEMP-AUCTION-CHANGE]` across `src/`.
2. Restore the original values / remove or uncomment each block as listed in the tables above.
3. Delete this `TEMP_REGISTRATION_CHANGES_REVERT.md` file once reverted (or keep for history).
4. Run `npm run build` to verify everything compiles cleanly.
