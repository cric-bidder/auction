# Temporary Player Registration & Admin Form Changes — Revert Guide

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

---

## 1. Player Self-Registration Form (`/register`)

**File:** `src/pages/RegistrationPage.jsx`

| # | Change | Lines | Current Code | Original Code (To Revert) |
|---|--------|-------|--------------|---------------------------|
| 3 | Default Gender to `'Male'` in initial `formData` | Line 28–29 | `gender: 'Male'` | `gender: ''` |
| 2 | Require DOB in `handleSubmit` | Lines 235–238 | `if (!formData.dob) { throw new Error("Date of Birth is required."); }` | Remove this `if` block |
| 6 | Require Address (`Village / Gaam`) in `handleSubmit` | Lines 240–243 | `if (!formData.area \|\| !formData.area.trim()) { throw new Error("Village / Gaam is required."); }` | Remove this `if` block |
| 3 | Fallback Gender to `'Male'` in `playerPayload` | Lines 267–268 | `gender: formData.gender \|\| 'Male',` | `gender: formData.gender \|\| null,` |
| 1 | Hide Email address input | Lines 632–637 | Commented out with `{/* [TEMP-AUCTION-CHANGE] #1 ... */}` | Uncomment `<div className="form-group">...Email address...</div>` |
| 2 | Date of Birth required in JSX | Lines 638–642 | `<label className="form-label">Date of Birth *</label>` and `<input required type="date" ... />` | Remove `*` from label and `required` from `<input>` |
| 3 | Hide Gender select in JSX | Lines 643–652 | Commented out with `{/* [TEMP-AUCTION-CHANGE] #3 ... */}` | Uncomment `<div className="form-group">...Gender *...</div>` |
| 4, 6 | Change Area label & make required | Lines 658–660 | `<label className="form-label">Village / Gaam *</label>` and `<input required type="text" name="area" ... />` | `<label className="form-label">Area / Village / City</label>` and remove `required` from `<input>` |
| 5 | Hide T-Shirt Print Name & T-Shirt Number | Lines 702–708 & 717–722 | Commented out with `{/* [TEMP-AUCTION-CHANGE] #5 ... */}` | Uncomment both `<div className="form-group">` blocks |

---

## 2. Admin Player Management Form (`/admin-players`)

**File:** `src/pages/AdminPlayersPage.jsx`

| # | Change | Lines | Current Code | Original Code (To Revert) |
|---|--------|-------|--------------|---------------------------|
| 3 | Default Gender to `'Male'` in `initialFormState` | Line 63–64 | `gender: 'Male'` | `gender: ''` |
| 3 | Fallback Gender to `'Male'` in `handleEditClick` | Lines 335–336 | `gender: p.gender \|\| 'Male'` | `gender: p.gender \|\| ''` |
| 2 | Require DOB in `handleFormSubmit` | Lines 390–391 | `if (!formData.dob) throw new Error("Date of Birth is required.");` | Remove this line |
| 6 | Require Address (`Village / Gaam`) in `handleFormSubmit` | Lines 392–393 | `if (!formData.area \|\| !formData.area.trim()) throw new Error("Village / Gaam is required.");` | Remove this line |
| 7 | Require T-Shirt Size in `handleFormSubmit` | Lines 394–395 | `if (!formData.tshirt_size) throw new Error("T-Shirt Size is required.");` | Remove this line |
| 8 | Require Player Photo in `handleFormSubmit` | Lines 396–397 | `if (!formData.photo && !editingPlayer?.photo_url) throw new Error("Player Photo is required.");` | Remove this line |
| 3 | Fallback Gender to `'Male'` in `playerPayload` | Lines 434–435 | `gender: formData.gender \|\| 'Male',` | `gender: formData.gender \|\| null,` |
| 1 | Hide Email input | Lines 803–808 | Commented out with `{/* [TEMP-AUCTION-CHANGE] #1 ... */}` | Uncomment `<div className="form-group">...Email...</div>` |
| 2 | Date of Birth required in JSX | Lines 809–813 | `<label className="form-label">Date of Birth *</label>` and `<input required type="date" ... />` | Remove `*` from label and `required` from `<input>` |
| 3 | Hide Gender select in JSX | Lines 814–823 | Commented out with `{/* [TEMP-AUCTION-CHANGE] #3 ... */}` | Uncomment `<div className="form-group">...Gender *...</div>` |
| 4, 6 | Change Area label & make required | Lines 825–827 | `<label className="form-label">Village / Gaam *</label>` and `<input required type="text" name="area" ... />` | `<label className="form-label">Area / City</label>` and remove `required` from `<input>` |
| 5 | Hide T-Shirt Print Name | Lines 867–872 | Commented out with `{/* [TEMP-AUCTION-CHANGE] #5 ... */}` | Uncomment `<div className="form-group">...T-Shirt Print Name...</div>` |
| 7 | T-Shirt Size required in JSX | Lines 873–882 | `<label className="form-label">T-Shirt Size *</label>` and `<select required name="tshirt_size" ...>` | Remove `*` from label and `required` from `<select>` |
| 5 | Hide T-Shirt Number | Lines 883–888 | Commented out with `{/* [TEMP-AUCTION-CHANGE] #5 ... */}` | Uncomment `<div className="form-group">...T-Shirt Number...</div>` |
| 8 | Player Photo required in JSX | Lines 893–897 | `<label className="form-label">Player Photo * ...</label>` and `<input required={!editingPlayer?.photo_url} type="file" ... />` | Remove `*` from label and `required={!editingPlayer?.photo_url}` from `<input>` |

---

## Quick Revert Checklist

1. Search for `[TEMP-AUCTION-CHANGE]` across `src/pages/RegistrationPage.jsx` and `src/pages/AdminPlayersPage.jsx`.
2. Restore the original values / uncomment each JSX block as listed in the tables above.
3. Delete this `TEMP_REGISTRATION_CHANGES_REVERT.md` file once reverted (or keep for history).
4. Run `npm run build` to verify everything compiles cleanly.
