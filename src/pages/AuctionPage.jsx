import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../services/supabase';
import { uploadToCloudinary, deleteFromCloudinary } from '../services/cloudinary';
import PageHeader from '../components/PageHeader';
import { Link } from 'react-router-dom';
import { Loader } from '../components/Loader';
import CleanAuctionModal from '../components/CleanAuctionModal';

const getAuctionInitials = (name) => {
  if (!name) return '';
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return words.map(w => w.charAt(0)).join('').slice(0, 2).toUpperCase();
};

const STATUS_BADGE_MAP = {
  running: {
    label: 'Running (Live)',
    bg: 'rgba(57, 255, 20, 0.16)',
    color: 'var(--accent-green)',
    border: 'rgba(57, 255, 20, 0.4)'
  },
  registration_open: {
    label: 'Registration Open',
    bg: 'rgba(56, 189, 248, 0.16)',
    color: '#38bdf8',
    border: 'rgba(56, 189, 248, 0.4)'
  },
  completed: {
    label: 'Completed',
    bg: 'rgba(255, 255, 255, 0.08)',
    color: '#cbd5e1',
    border: 'rgba(255, 255, 255, 0.2)'
  },
  draft: {
    label: 'Draft (Hidden)',
    bg: 'rgba(245, 158, 11, 0.15)',
    color: '#fbbf24',
    border: 'rgba(245, 158, 11, 0.35)'
  }
};

const AuctionPage = () => {
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [successMsg, setSuccessMsg] = useState('');
  const [formError, setFormError] = useState('');

  const [auctionsList, setAuctionsList] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingAuction, setEditingAuction] = useState(null);
  const [auctionToClean, setAuctionToClean] = useState(null);
  const [showCleanModal, setShowCleanModal] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const fileInputRef = useRef(null);
  const qrInputRef = useRef(null);

  const initialFormState = {
    auction_name: '',
    auction_code: '',
    auction_date: '',
    venue: '',
    status: 'draft',
    logo: null,
    qr_code: null,
    per_player_fees: '',
    number_of_teams: '',
    number_of_icon: '',
    number_of_owner: '',
    base_price: '',
    max_budget: '',
    max_players: '',
    registration_type: 'private',
    ask_tshirt_details: false,
    youtube_live_url: '',
    is_live_streaming: false,
    is_separate_gender: false,
    is_icon_paid: false
  };

  const [formData, setFormData] = useState(initialFormState);

  const fetchAuctions = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('auctions')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setAuctionsList(data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAuctions();
  }, []);

  const resetFileInputs = () => {
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (qrInputRef.current) qrInputRef.current.value = '';
  };

  const handleChange = (e) => {
    const { name, value, files, type, checked } = e.target;
    if (files) {
      setFormData(prev => ({ ...prev, [name]: files[0] }));
    } else if (type === 'checkbox') {
      setFormData(prev => ({ ...prev, [name]: checked }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleAddClick = () => {
    setEditingAuction(null);
    setFormData(initialFormState);
    setSuccessMsg('');
    setFormError('');
    resetFileInputs();
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEditClick = (auction) => {
    setEditingAuction(auction);
    setFormData({
      auction_name: auction.auction_name || '',
      auction_code: auction.auction_code || '',
      auction_date: auction.auction_date || '',
      venue: auction.venue || '',
      status: auction.status || 'draft',
      per_player_fees: auction.per_player_fees || '',
      number_of_teams: auction.number_of_teams || '',
      number_of_icon: auction.number_of_icon || '',
      number_of_owner: auction.number_of_owner || '',
      base_price: auction.base_price || '',
      max_budget: auction.max_budget || '',
      max_players: auction.max_players || '',
      registration_type: auction.registration_type || 'private',
      ask_tshirt_details: auction.ask_tshirt_details || false,
      youtube_live_url: auction.youtube_live_url || '',
      is_live_streaming: auction.is_live_streaming || false,
      is_separate_gender: auction.is_separate_gender || false,
      is_icon_paid: auction.is_icon_paid || false,
      logo: null,
      qr_code: null
    });
    setSuccessMsg('');
    setFormError('');
    resetFileInputs();
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelForm = () => {
    setShowForm(false);
    setEditingAuction(null);
    setFormData(initialFormState);
    resetFileInputs();
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSuccessMsg('');
    setSubmitting(true);

    try {
      let auction_logo = editingAuction ? editingAuction.auction_logo : null;
      let qr_code_url = editingAuction ? editingAuction.qr_code_url : null;

      if (formData.logo) {
        if (auction_logo) {
          await deleteFromCloudinary(auction_logo);
        }
        auction_logo = await uploadToCloudinary(formData.logo);
      }

      if (formData.qr_code) {
        if (qr_code_url) {
          await deleteFromCloudinary(qr_code_url);
        }
        qr_code_url = await uploadToCloudinary(formData.qr_code);
      }

      const payload = {
        auction_name: formData.auction_name,
        auction_code: formData.auction_code,
        auction_date: formData.auction_date || null,
        venue: formData.venue || null,
        status: formData.status,
        registration_type: formData.registration_type || 'private',
        ask_tshirt_details: !!formData.ask_tshirt_details,
        youtube_live_url: formData.youtube_live_url || null,
        is_live_streaming: !!formData.is_live_streaming,
        is_separate_gender: !!formData.is_separate_gender,
        is_icon_paid: !!formData.is_icon_paid,
        per_player_fees: formData.per_player_fees ? parseFloat(formData.per_player_fees) : null,
        number_of_teams: formData.number_of_teams ? parseInt(formData.number_of_teams, 10) : null,
        number_of_icon: formData.number_of_icon ? parseInt(formData.number_of_icon, 10) : null,
        number_of_owner: formData.number_of_owner ? parseInt(formData.number_of_owner, 10) : null,
        base_price: formData.base_price ? parseFloat(formData.base_price) : null,
        max_budget: formData.max_budget ? parseFloat(formData.max_budget) : null,
        max_players: formData.max_players ? parseInt(formData.max_players, 10) : null,
        auction_logo,
        qr_code_url
      };

      if (editingAuction) {
        const { error } = await supabase
          .from('auctions')
          .update(payload)
          .eq('id', editingAuction.id);

        if (error) throw error;
        setSuccessMsg(`Auction "${formData.auction_name}" updated successfully!`);
      } else {
        const { error } = await supabase
          .from('auctions')
          .insert([payload]);

        if (error) throw error;
        setSuccessMsg(`Auction "${formData.auction_name}" created successfully!`);
      }

      setFormData(initialFormState);
      setEditingAuction(null);
      setShowForm(false);
      resetFileInputs();

      await fetchAuctions();
    } catch (err) {
      console.error(err);
      setFormError(err.message || 'Failed to save auction. Ensure all required columns exist in Supabase.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredAuctions = auctionsList.filter(a => {
    const matchesStatus = statusFilter === 'all' || a.status === statusFilter;
    const low = searchTerm.toLowerCase().trim();
    const matchesSearch = !low ||
      (a.auction_name || '').toLowerCase().includes(low) ||
      (a.auction_code || '').toLowerCase().includes(low) ||
      (a.venue || '').toLowerCase().includes(low);
    return matchesStatus && matchesSearch;
  });

  const liveCount = auctionsList.filter(a => a.status === 'running').length;
  const openCount = auctionsList.filter(a => a.status === 'registration_open').length;
  const draftCount = auctionsList.filter(a => a.status === 'draft').length;
  const completedCount = auctionsList.filter(a => a.status === 'completed').length;

  return (
    <div className="flex-col min-h-screen">
      <div className="spotlight"></div>
      <PageHeader title="Auction Management" subtitle="Create, Update, and Manage Tournaments" showLogos={false} />

      <main className="container" style={{ width: '100%', padding: '2rem 1rem 4rem', zIndex: 1, position: 'relative', maxWidth: '1200px' }}>
        {/* Top Action Toolbar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.75rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Link to="/admin" className="btn btn-outline" style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}>
              ← Back to Admin
            </Link>
            {!showForm && (
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid var(--glass-border)', padding: '0.3rem 0.75rem', borderRadius: '20px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Total: <strong style={{ color: 'var(--accent-gold)' }}>{auctionsList.length}</strong>
                </span>
                {liveCount > 0 && (
                  <span style={{ background: 'rgba(57,255,20,0.12)', border: '1px solid rgba(57,255,20,0.3)', padding: '0.3rem 0.75rem', borderRadius: '20px', fontSize: '0.8rem', color: 'var(--accent-green)' }}>
                    Live: <strong>{liveCount}</strong>
                  </span>
                )}
                {openCount > 0 && (
                  <span style={{ background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)', padding: '0.3rem 0.75rem', borderRadius: '20px', fontSize: '0.8rem', color: '#38bdf8' }}>
                    Open: <strong>{openCount}</strong>
                  </span>
                )}
                {draftCount > 0 && (
                  <span style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.3)', padding: '0.3rem 0.75rem', borderRadius: '20px', fontSize: '0.8rem', color: '#fbbf24' }}>
                    Draft: <strong>{draftCount}</strong>
                  </span>
                )}
                {completedCount > 0 && (
                  <span style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.2)', padding: '0.3rem 0.75rem', borderRadius: '20px', fontSize: '0.8rem', color: '#cbd5e1' }}>
                    Done: <strong>{completedCount}</strong>
                  </span>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            {!showForm ? (
              <button
                type="button"
                onClick={handleAddClick}
                className="btn btn-primary"
                style={{ padding: '0.6rem 1.25rem', fontSize: '0.95rem', fontWeight: 'bold', background: 'var(--accent-gold)', color: '#000' }}
              >
                + Add Auction
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCancelForm}
                className="btn btn-outline"
                style={{ padding: '0.55rem 1.1rem', fontSize: '0.9rem' }}
              >
                ← Back to Auctions List
              </button>
            )}
          </div>
        </div>

        {/* Feedback Banners */}
        {successMsg && (
          <div style={{ background: 'rgba(57, 255, 20, 0.12)', border: '1px solid var(--accent-green)', color: 'var(--accent-green)', padding: '1rem 1.25rem', borderRadius: '8px', marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
            <span>✅ {successMsg}</span>
            <button type="button" onClick={() => setSuccessMsg('')} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: '1.1rem' }}>✕</button>
          </div>
        )}

        {showForm ? (
          /* CREATE / UPDATE FORM VIEW */
          <div className="glass-panel responsive-padding" style={{ width: '100%', maxWidth: '860px', margin: '0 auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.85rem', marginBottom: '1.75rem', gap: '1rem', flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ color: 'var(--accent-gold)', margin: 0 }}>
                  {editingAuction ? `Update Auction: ${editingAuction.auction_name}` : 'Create New Auction'}
                </h2>
                <p className="text-muted" style={{ margin: '0.25rem 0 0', fontSize: '0.85rem' }}>
                  {editingAuction ? `Editing tournament code "${editingAuction.auction_code}"` : 'Configure teams, budget, registration access, and media'}
                </p>
              </div>
              <button type="button" onClick={handleCancelForm} className="btn btn-outline" style={{ padding: '0.35rem 0.85rem', fontSize: '0.85rem' }}>
                Cancel
              </button>
            </div>

            {formError && (
              <div style={{ background: 'rgba(255,0,0,0.1)', border: '1px solid #ff4444', color: '#ff4444', padding: '1rem', borderRadius: '6px', marginBottom: '1.5rem' }}>
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <h3 style={{ color: 'var(--accent-gold)', fontSize: '1rem', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '1rem' }}>
                1. Tournament Identity & Schedule
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem 1.5rem', marginBottom: '2rem' }}>
                <div className="form-group">
                  <label className="form-label">Auction Name *</label>
                  <input required type="text" name="auction_name" value={formData.auction_name} onChange={handleChange} className="form-input" placeholder="e.g. IPL 2026" />
                </div>
                <div className="form-group">
                  <label className="form-label">Auction Code * (Unique)</label>
                  <input required type="text" name="auction_code" value={formData.auction_code} onChange={handleChange} className="form-input" placeholder="e.g. IPL26" disabled={!!editingAuction} />
                </div>
                <div className="form-group">
                  <label className="form-label">Date</label>
                  <input type="date" name="auction_date" value={formData.auction_date} onChange={handleChange} className="form-input" />
                </div>
                <div className="form-group">
                  <label className="form-label">Venue</label>
                  <input type="text" name="venue" value={formData.venue} onChange={handleChange} className="form-input" placeholder="e.g. Wankhede Stadium" />
                </div>
                <div className="form-group">
                  <label className="form-label">Status *</label>
                  <select required name="status" value={formData.status} onChange={handleChange} className="form-select">
                    <option value="draft">Draft (Hidden)</option>
                    <option value="registration_open">Registration Open</option>
                    <option value="running">Running (Live)</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Registration Access *</label>
                  <select required name="registration_type" value={formData.registration_type} onChange={handleChange} className="form-select">
                    <option value="private">Private (Invitation Link Required)</option>
                    <option value="public">Public (Open Link for Anyone)</option>
                  </select>
                </div>
              </div>

              <h3 style={{ color: 'var(--accent-gold)', fontSize: '1rem', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '1rem', borderTop: '1px solid var(--border-color)', paddingTop: '1.5rem' }}>
                2. Teams, Budget & Fees
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem 1.5rem', marginBottom: '2rem' }}>
                <div className="form-group">
                  <label className="form-label">Number of Teams</label>
                  <input type="number" name="number_of_teams" value={formData.number_of_teams} onChange={handleChange} className="form-input" placeholder="e.g. 8" min="0" />
                </div>
                <div className="form-group">
                  <label className="form-label">Max Players Per Team</label>
                  <input type="number" name="max_players" value={formData.max_players} onChange={handleChange} className="form-input" placeholder="e.g. 11" min="1" />
                </div>
                <div className="form-group">
                  <label className="form-label">Icons Per Team</label>
                  <input type="number" name="number_of_icon" value={formData.number_of_icon} onChange={handleChange} className="form-input" placeholder="e.g. 2" min="0" />
                </div>
                <div className="form-group">
                  <label className="form-label">Owners Per Team</label>
                  <input type="number" name="number_of_owner" value={formData.number_of_owner} onChange={handleChange} className="form-input" placeholder="e.g. 1" min="0" />
                </div>
                <div className="form-group">
                  <label className="form-label">Max Budget Per Team (₹)</label>
                  <input type="number" name="max_budget" value={formData.max_budget} onChange={handleChange} className="form-input" placeholder="e.g. 100000" min="0" />
                </div>
                <div className="form-group">
                  <label className="form-label">Base Price (₹)</label>
                  <input type="number" name="base_price" value={formData.base_price} onChange={handleChange} className="form-input" placeholder="e.g. 1000" min="0" />
                </div>
                <div className="form-group">
                  <label className="form-label">Per Player Fee (₹)</label>
                  <input type="number" name="per_player_fees" value={formData.per_player_fees} onChange={handleChange} className="form-input" placeholder="e.g. 500" min="0" />
                </div>
              </div>

              <h3 style={{ color: 'var(--accent-gold)', fontSize: '1rem', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '1rem', borderTop: '1px solid var(--border-color)', paddingTop: '1.5rem' }}>
                3. Rules, Streaming & Media
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem 1.5rem' }}>
                <div className="form-group">
                  <label className="form-label">T-Shirt Registration Details *</label>
                  <select required name="ask_tshirt_details" value={formData.ask_tshirt_details ? 'true' : 'false'} onChange={(e) => setFormData(prev => ({ ...prev, ask_tshirt_details: e.target.value === 'true' }))} className="form-select">
                    <option value="false">Disabled (Do not ask T-Shirt details)</option>
                    <option value="true">Enabled (Ask T-Shirt details)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Enable YouTube Embed on Website</label>
                  <select name="is_live_streaming" value={formData.is_live_streaming ? 'true' : 'false'} onChange={(e) => setFormData(prev => ({ ...prev, is_live_streaming: e.target.value === 'true' }))} className="form-select">
                    <option value="false">Disabled</option>
                    <option value="true">Enabled (Show Watch Live Stream on Homepage)</option>
                  </select>
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="form-label">YouTube Live Stream URL / Video ID</label>
                  <input type="text" name="youtube_live_url" value={formData.youtube_live_url} onChange={handleChange} className="form-input" placeholder="e.g. https://youtube.com/watch?v=..." />
                </div>

                <div className="form-group" style={{ gridColumn: '1 / -1', background: 'rgba(255,215,0,0.05)', padding: '1rem', borderRadius: '8px', border: '1px solid rgba(255,215,0,0.2)' }}>
                  <label className="form-label" style={{ color: 'var(--accent-gold)', fontWeight: 'bold' }}>
                    Separate Auction for Male & Female Players?
                  </label>
                  <select name="is_separate_gender" value={formData.is_separate_gender ? 'true' : 'false'} onChange={(e) => setFormData(prev => ({ ...prev, is_separate_gender: e.target.value === 'true' }))} className="form-select">
                    <option value="false">No (Combined / Unified Auction - Default)</option>
                    <option value="true">Yes (Separate Male & Female Teams & Bidding Sessions)</option>
                  </select>
                  <span className="text-muted" style={{ fontSize: '0.8rem', display: 'block', marginTop: '0.3rem' }}>
                    If enabled, you can assign teams as Male/Female and switch between Male and Female bidding sessions during Live Auction & Random Draw within this single auction.
                  </span>
                </div>

                <div className="form-group" style={{ gridColumn: '1 / -1', background: 'rgba(57,255,20,0.04)', padding: '1rem', borderRadius: '8px', border: '1px solid rgba(57,255,20,0.2)' }}>
                  <label className="form-label" style={{ color: 'var(--accent-green)', fontWeight: 'bold' }}>
                    Icon Player Pricing Mode
                  </label>
                  <select name="is_icon_paid" value={formData.is_icon_paid ? 'true' : 'false'} onChange={(e) => setFormData(prev => ({ ...prev, is_icon_paid: e.target.value === 'true' }))} className="form-select">
                    <option value="false">Free / Retained at ₹0 (Default - No budget deduction)</option>
                    <option value="true">Pre-Decided Fixed Price (Deducts from each team's budget)</option>
                  </select>
                  <span className="text-muted" style={{ fontSize: '0.8rem', display: 'block', marginTop: '0.3rem' }}>
                    If enabled, organizers can assign a different pre-decided price for each team's icon player(s) on the Teams page before the auction starts, and that amount is deducted from the team's budget.
                  </span>
                </div>

                <div className="form-group">
                  <label className="form-label">Auction Logo {editingAuction?.auction_logo && '(Uploaded)'}</label>
                  <input type="file" name="logo" accept="image/*" onChange={handleChange} className="form-input" ref={fileInputRef} />
                </div>
                <div className="form-group">
                  <label className="form-label">Payment QR Code {editingAuction?.qr_code_url && '(Uploaded)'}</label>
                  <input type="file" name="qr_code" accept="image/*" onChange={handleChange} className="form-input" ref={qrInputRef} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '2rem', flexWrap: 'wrap' }}>
                <button type="submit" disabled={submitting} className="btn btn-primary" style={{ minWidth: '200px', padding: '0.75rem 1.5rem', fontWeight: 'bold' }}>
                  {submitting ? 'Saving...' : (editingAuction ? 'Update Auction' : 'Create Auction')}
                </button>
                <button type="button" disabled={submitting} onClick={handleCancelForm} className="btn btn-outline" style={{ padding: '0.75rem 1.5rem' }}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        ) : (
          /* AUCTIONS LIST VIEW */
          <div className="glass-panel" style={{ width: '100%', padding: '1.75rem' }}>
            {/* List Filter Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem', paddingBottom: '1rem', borderBottom: '1px solid var(--glass-border)', flexWrap: 'wrap' }}>
              <h2 style={{ color: 'var(--text-main)', margin: 0, fontSize: '1.35rem' }}>
                All Auctions ({filteredAuctions.length})
              </h2>

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', flex: '1', justifyContent: 'flex-end', minWidth: '260px' }}>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="form-select"
                  style={{ width: 'auto', minWidth: '165px', fontSize: '0.9rem' }}
                >
                  <option value="all">All Statuses</option>
                  <option value="running">🔴 Running (Live)</option>
                  <option value="registration_open">🟢 Registration Open</option>
                  <option value="draft">🟡 Draft</option>
                  <option value="completed">⚪ Completed</option>
                </select>

                <input
                  type="text"
                  placeholder="Search by name, code or venue..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="form-input"
                  style={{ width: '100%', maxWidth: '280px', fontSize: '0.9rem' }}
                />
              </div>
            </div>

            {loading ? (
              <Loader message="Fetching Auctions..." />
            ) : filteredAuctions.length === 0 ? (
              <div className="text-center" style={{ padding: '3rem 1rem' }}>
                <p className="text-muted" style={{ marginBottom: '1.25rem' }}>
                  {auctionsList.length === 0 ? 'No auctions created yet.' : 'No auctions match your search or filter.'}
                </p>
                {auctionsList.length === 0 && (
                  <button type="button" onClick={handleAddClick} className="btn btn-primary" style={{ background: 'var(--accent-gold)', color: '#000', fontWeight: 'bold' }}>
                    + Add Your First Auction
                  </button>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {filteredAuctions.map(a => {
                  const isPublic = a.registration_type === 'public';
                  const publicRegUrl = `${window.location.origin}${window.location.pathname}#/register?code=${a.auction_code}`;
                  const statusBadge = STATUS_BADGE_MAP[a.status] || {
                    label: (a.status || 'draft').replace('_', ' '),
                    bg: 'rgba(255,255,255,0.08)',
                    color: 'var(--text-muted)',
                    border: 'rgba(255,255,255,0.2)'
                  };

                  return (
                    <div
                      key={a.id}
                      style={{
                        background: 'rgba(0, 0, 0, 0.28)',
                        border: '1px solid var(--glass-border)',
                        borderRadius: '12px',
                        padding: '1.25rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '1rem'
                      }}
                    >
                      {/* Top Row: Logo + Title + Badges + Actions */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', minWidth: '240px', flex: '1' }}>
                          {a.auction_logo ? (
                            <img
                              src={a.auction_logo}
                              alt={a.auction_name}
                              style={{ width: 56, height: 56, objectFit: 'contain', borderRadius: '10px', background: '#fff', padding: '4px', border: '1.5px solid var(--accent-gold)', flexShrink: 0 }}
                            />
                          ) : (
                            <div style={{ width: 56, height: 56, borderRadius: '10px', background: 'var(--accent-gold)', color: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem', fontWeight: 'bold', flexShrink: 0, overflow: 'hidden', lineHeight: 1 }}>
                              {getAuctionInitials(a.auction_name)}
                            </div>
                          )}

                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#fff' }}>{a.auction_name}</h3>
                              <span style={{
                                padding: '0.18rem 0.6rem',
                                borderRadius: '20px',
                                fontSize: '0.72rem',
                                fontWeight: 'bold',
                                textTransform: 'uppercase',
                                background: statusBadge.bg,
                                color: statusBadge.color,
                                border: `1px solid ${statusBadge.border}`
                              }}>
                                {statusBadge.label}
                              </span>
                              <span style={{
                                padding: '0.18rem 0.6rem',
                                borderRadius: '20px',
                                fontSize: '0.72rem',
                                fontWeight: 'bold',
                                textTransform: 'uppercase',
                                background: isPublic ? 'rgba(57, 255, 20, 0.12)' : 'rgba(255, 193, 7, 0.12)',
                                color: isPublic ? 'var(--accent-green)' : '#ffc107',
                                border: `1px solid ${isPublic ? 'rgba(57, 255, 20, 0.35)' : 'rgba(255, 193, 7, 0.35)'}`
                              }}>
                                {isPublic ? '🌐 Public' : '🔒 Private'}
                              </span>
                            </div>

                            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.3rem', alignItems: 'center' }}>
                              <span>Code: <strong style={{ color: 'var(--accent-gold)' }}>{a.auction_code}</strong></span>
                              {a.venue && <span>• 📍 {a.venue}</span>}
                              {a.auction_date && <span>• 📅 {a.auction_date}</span>}
                            </div>

                            {(a.is_separate_gender || a.is_icon_paid || a.ask_tshirt_details || a.qr_code_url) && (
                              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.45rem' }}>
                                {a.is_icon_paid && (
                                  <span style={{ padding: '0.12rem 0.5rem', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 'bold', background: 'rgba(255,215,0,0.15)', color: 'var(--accent-gold)', border: '1px solid rgba(255,215,0,0.3)' }}>
                                    ⭐ Paid Icons
                                  </span>
                                )}
                                {a.is_separate_gender && (
                                  <span style={{ padding: '0.12rem 0.5rem', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 'bold', background: 'rgba(236,72,153,0.15)', color: '#f472b6', border: '1px solid rgba(236,72,153,0.3)' }}>
                                    ♂ Male & ♀ Female Separate
                                  </span>
                                )}
                                {a.ask_tshirt_details && (
                                  <span style={{ padding: '0.12rem 0.5rem', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 'bold', background: 'rgba(56,189,248,0.15)', color: '#38bdf8', border: '1px solid rgba(56,189,248,0.3)' }}>
                                    👕 T-Shirt Details
                                  </span>
                                )}
                                {a.qr_code_url && (
                                  <span style={{ padding: '0.12rem 0.5rem', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 'bold', background: 'rgba(57,255,20,0.12)', color: 'var(--accent-green)', border: '1px solid rgba(57,255,20,0.3)' }}>
                                    ✓ Payment QR
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Actions: Copy Link, Update, Delete */}
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                          {isPublic && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(publicRegUrl);
                                alert(`Public registration link copied to clipboard!\n\n${publicRegUrl}`);
                              }}
                              className="btn btn-outline"
                              style={{ padding: '0.45rem 0.85rem', fontSize: '0.82rem' }}
                            >
                              📋 Copy Reg Link
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleEditClick(a)}
                            className="btn btn-outline"
                            style={{ padding: '0.45rem 0.95rem', fontSize: '0.85rem', borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                          >
                            ✏️ Update
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAuctionToClean(a);
                              setShowCleanModal(true);
                            }}
                            className="btn"
                            style={{
                              padding: '0.45rem 0.95rem',
                              fontSize: '0.85rem',
                              background: 'rgba(239, 68, 68, 0.15)',
                              border: '1px solid #ef4444',
                              color: '#ef4444'
                            }}
                            title="Delete tournament, all its data, and Cloudinary images"
                          >
                            🗑️ Delete
                          </button>
                        </div>
                      </div>

                      {/* Bottom Metrics Strip */}
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                        gap: '0.75rem',
                        paddingTop: '0.85rem',
                        borderTop: '1px solid rgba(255,255,255,0.07)',
                        fontSize: '0.82rem'
                      }}>
                        <div>
                          <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.72rem', textTransform: 'uppercase' }}>Teams / Squad</span>
                          <strong>{a.number_of_teams || 0} Teams</strong> <span className="text-muted">({a.max_players || 11} max)</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.72rem', textTransform: 'uppercase' }}>Icons / Owners</span>
                          <strong>{a.number_of_icon || 0} Icons</strong> <span className="text-muted">| {a.number_of_owner || 0} Owners</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.72rem', textTransform: 'uppercase' }}>Max Budget</span>
                          <strong style={{ color: 'var(--accent-gold)' }}>{a.max_budget ? `₹${Number(a.max_budget).toLocaleString('en-IN')}` : '-'}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.72rem', textTransform: 'uppercase' }}>Base Price</span>
                          <strong>{a.base_price ? `₹${Number(a.base_price).toLocaleString('en-IN')}` : '-'}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.72rem', textTransform: 'uppercase' }}>Registration Fee</span>
                          <strong style={{ color: 'var(--accent-green)' }}>{a.per_player_fees ? `₹${Number(a.per_player_fees).toLocaleString('en-IN')}` : '-'}</strong>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Clean / Delete Auction Modal */}
        {auctionToClean && (
          <CleanAuctionModal
            auction={auctionToClean}
            isOpen={showCleanModal}
            onClose={() => {
              setShowCleanModal(false);
              setAuctionToClean(null);
            }}
            onSuccess={(result) => {
              if (localStorage.getItem('cap_admin_selected_auction_code') === auctionToClean.auction_code) {
                localStorage.removeItem('cap_admin_selected_auction_code');
              }
              setSuccessMsg(`Tournament "${auctionToClean.auction_name}" and ${result.deletedMediaCount || 0} Cloudinary assets were deleted!`);
              fetchAuctions();
            }}
          />
        )}
      </main>
    </div>
  );
};

export default AuctionPage;
