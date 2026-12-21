import React, { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { 
  collection, 
  query, 
  onSnapshot, 
  addDoc, 
  doc, 
  updateDoc, 
  getDocs, 
  where,
  setDoc,
  increment 
} from 'firebase/firestore';
import { LuckyDraw, UserProfile, Ticket, Winner } from '../types';
import { Shield, Plus, Coins, Users, Youtube, Download, Trophy, Ban, CheckCircle, Search, RefreshCw, Settings, Sparkles, FileSpreadsheet, X, Check, Pencil } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { LuckyDrawSpreadsheet } from './LuckyDrawSpreadsheet';

export const AdminPanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'draws' | 'coins' | 'users' | 'settings'>('draws');

  // Lucky Draw Manager State
  const [draws, setDraws] = useState<LuckyDraw[]>([]);
  const [allTickets, setAllTickets] = useState<Ticket[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newDrawType, setNewDrawType] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [newTotalTickets, setNewTotalTickets] = useState<string>('');
  const [newTicketPriceCoins, setNewTicketPriceCoins] = useState<string>('');
  const [newPrizeAmount, setNewPrizeAmount] = useState<string>('');

  // Edit Lucky Draw Modal State
  const [editingDraw, setEditingDraw] = useState<LuckyDraw | null>(null);
  const [editTitle, setEditTitle] = useState<string>('');
  const [editTotalTickets, setEditTotalTickets] = useState<string>('');
  const [editTicketPriceCoins, setEditTicketPriceCoins] = useState<string>('');
  const [editPrizeAmount, setEditPrizeAmount] = useState<string>('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Manual Winner Selection Modal State
  const [winnerModalDraw, setWinnerModalDraw] = useState<LuckyDraw | null>(null);
  const [manualTicketNumber, setManualTicketNumber] = useState<string>('');
  const [manualWinnerError, setManualWinnerError] = useState<string | null>(null);
  const [isPublishingWinner, setIsPublishingWinner] = useState(false);

  // Users State
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [userSearch, setUserSearch] = useState('');

  // Coin Grant State
  const [selectedUserUid, setSelectedUserUid] = useState('');
  const [grantAmount, setGrantAmount] = useState(50);

  // Settings State
  const [youtubeLiveUrl, setYoutubeLiveUrl] = useState('https://www.youtube.com/embed/live_stream?channel=UC_x5XG1OV2P6uZZ5FSM9Ttw');
  const [isLiveActive, setIsLiveActive] = useState(true);
  const [dailySpinLimit, setDailySpinLimit] = useState(3);
  const [announcement, setAnnouncement] = useState('1X Luck - Live Draw & Winner Announcement');

  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Load Draws & Users
  useEffect(() => {
    const drawsPath = 'luckyDraws';
    const unsubDraws = onSnapshot(collection(db, drawsPath), (snap) => {
      const list: LuckyDraw[] = [];
      snap.docs.forEach((d) => list.push({ id: d.id, ...d.data() } as LuckyDraw));
      setDraws(list);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, drawsPath);
    });

    const usersPath = 'users';
    const unsubUsers = onSnapshot(collection(db, usersPath), (snap) => {
      const list: UserProfile[] = [];
      snap.docs.forEach((d) => list.push({ uid: d.id, ...d.data() } as UserProfile));
      setUsers(list);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, usersPath);
    });

    const ticketsPath = 'tickets';
    const unsubTickets = onSnapshot(collection(db, ticketsPath), (snap) => {
      const list: Ticket[] = [];
      snap.docs.forEach((d) => list.push({ id: d.id, ...d.data() } as Ticket));
      list.sort((a, b) => new Date(b.purchasedAt || 0).getTime() - new Date(a.purchasedAt || 0).getTime());
      setAllTickets(list);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, ticketsPath);
    });

    const settingsPath = 'settings/app_config';
    const unsubSettings = onSnapshot(doc(db, 'settings', 'app_config'), (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        if (d.youtubeLiveUrl) setYoutubeLiveUrl(d.youtubeLiveUrl);
        if (d.isLiveActive !== undefined) setIsLiveActive(d.isLiveActive);
        if (d.dailySpinLimit) setDailySpinLimit(d.dailySpinLimit);
        if (d.announcement) setAnnouncement(d.announcement);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, settingsPath);
    });

    return () => {
      unsubDraws();
      unsubUsers();
      unsubTickets();
      unsubSettings();
    };
  }, []);

  // Sanitize numeric text inputs to non-negative whole numbers without stuck leading zeros
  const sanitizeWholeNumberInput = (raw: string): string | null => {
    if (raw === '') return '';
    if (/^\d+$/.test(raw)) {
      return raw.replace(/^0+(?=\d)/, '');
    }
    return null;
  };

  // Create new Lucky Draw
  const handleCreateDraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTotalTickets =
      newTotalTickets.trim() === '' ? 0 : Number.parseInt(newTotalTickets, 10);
    if (Number.isNaN(parsedTotalTickets) || parsedTotalTickets < 0) {
      setMsg({ type: 'error', text: 'Please enter a valid number for Total Tickets (0 or more).' });
      return;
    }

    const parsedTicketPrice =
      newTicketPriceCoins.trim() === '' ? NaN : Number.parseInt(newTicketPriceCoins, 10);
    if (Number.isNaN(parsedTicketPrice) || parsedTicketPrice < 0) {
      setMsg({ type: 'error', text: 'Please enter a valid Ticket Price in coins (0 or more).' });
      return;
    }

    const cleanTitle = newTitle.trim() || `${newDrawType.toUpperCase()} Lucky Draw`;
    const cleanPrizeAmount = newPrizeAmount.trim();

    try {
      await addDoc(collection(db, 'luckyDraws'), {
        title: cleanTitle,
        drawType: newDrawType,
        totalTickets: parsedTotalTickets,
        soldTickets: 0,
        ticketPriceCoins: parsedTicketPrice,
        prizeAmount: cleanPrizeAmount,
        status: 'active',
        createdAt: new Date().toISOString()
      });

      // Send app notification
      await addDoc(collection(db, 'notifications'), {
        title: '🎉 New Lucky Draw Started!',
        body: `${cleanTitle} is now LIVE! Total Tickets: ${parsedTotalTickets}. Ticket Price: ${parsedTicketPrice} Coins.`,
        type: 'draw',
        createdAt: new Date().toISOString()
      });

      setNewTitle('');
      setNewTotalTickets('');
      setNewTicketPriceCoins('');
      setNewPrizeAmount('');
      setMsg({ type: 'success', text: 'Lucky Draw created successfully!' });
      setTimeout(() => setMsg(null), 3000);
    } catch (err: any) {
      console.error(err);
      setMsg({ type: 'error', text: 'Failed to create draw.' });
    }
  };

  // Open Edit Modal for an existing Lucky Draw
  const handleOpenEditDraw = (draw: LuckyDraw) => {
    setEditingDraw(draw);
    setEditTitle(draw.title || '');
    setEditTotalTickets(draw.totalTickets !== undefined && draw.totalTickets !== null ? String(draw.totalTickets) : '');
    setEditTicketPriceCoins(draw.ticketPriceCoins !== undefined && draw.ticketPriceCoins !== null ? String(draw.ticketPriceCoins) : '');
    setEditPrizeAmount(draw.prizeAmount || '');
    setIsSavingEdit(false);
  };

  // Save edits to an existing Lucky Draw
  const handleSaveEditDraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDraw || isSavingEdit) return;

    const parsedTotalTickets =
      editTotalTickets.trim() === '' ? 0 : Number.parseInt(editTotalTickets, 10);
    if (Number.isNaN(parsedTotalTickets) || parsedTotalTickets < 0) {
      setMsg({ type: 'error', text: 'Please enter a valid number for Total Tickets (0 or more).' });
      return;
    }

    const parsedTicketPrice =
      editTicketPriceCoins.trim() === '' ? NaN : Number.parseInt(editTicketPriceCoins, 10);
    if (Number.isNaN(parsedTicketPrice) || parsedTicketPrice < 0) {
      setMsg({ type: 'error', text: 'Please enter a valid Ticket Price in coins (0 or more).' });
      return;
    }

    setIsSavingEdit(true);
    try {
      await updateDoc(doc(db, 'luckyDraws', editingDraw.id), {
        title: editTitle.trim() || editingDraw.title,
        totalTickets: parsedTotalTickets,
        ticketPriceCoins: parsedTicketPrice,
        prizeAmount: editPrizeAmount.trim()
      });

      setEditingDraw(null);
      setMsg({ type: 'success', text: 'Lucky Draw updated successfully!' });
      setTimeout(() => setMsg(null), 3000);
    } catch (err: any) {
      console.error(err);
      setMsg({ type: 'error', text: 'Failed to update draw.' });
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Open Manual Winner Selection Modal for a Draw
  const handleOpenWinnerModal = (draw: LuckyDraw) => {
    const drawTickets = allTickets.filter((t) => t.drawId === draw.id);
    if (drawTickets.length === 0) {
      setMsg({ type: 'error', text: 'Cannot select winner: 0 tickets sold for this draw!' });
      setTimeout(() => setMsg(null), 3000);
      return;
    }

    setWinnerModalDraw(draw);
    setManualTicketNumber('');
    setManualWinnerError(null);
    setIsPublishingWinner(false);
  };

  // Look up the manually entered ticket inside the active draw
  const winnerModalTickets = winnerModalDraw
    ? allTickets.filter((t) => t.drawId === winnerModalDraw.id)
    : [];

  const parsedManualTicketNumber =
    manualTicketNumber.trim() !== '' && /^\d+$/.test(manualTicketNumber.trim())
      ? Number.parseInt(manualTicketNumber.trim(), 10)
      : null;

  const matchedManualTicket =
    parsedManualTicketNumber !== null
      ? winnerModalTickets.find((t) => t.ticketNumber === parsedManualTicketNumber) || null
      : null;

  // Confirm & Publish Manually Selected Winner to Firestore
  const handleConfirmManualWinner = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!winnerModalDraw || isPublishingWinner) return;

    if (parsedManualTicketNumber === null) {
      setManualWinnerError('Please enter a valid winning ticket number.');
      return;
    }

    const ticket = winnerModalTickets.find((t) => t.ticketNumber === parsedManualTicketNumber);
    if (!ticket) {
      setManualWinnerError(`Ticket #${String(parsedManualTicketNumber).padStart(3, '0')} was not found among sold tickets for this draw.`);
      return;
    }

    setManualWinnerError(null);
    setIsPublishingWinner(true);

    try {
      const draw = winnerModalDraw;

      const drawRef = doc(db, 'luckyDraws', draw.id);
      await updateDoc(drawRef, {
        status: 'completed',
        winnerTicketNumber: ticket.ticketNumber,
        winnerUid: ticket.userUid,
        winnerName: ticket.userName,
        winnerMaskedMobile: ticket.userMobileMasked,
        winnerCity: ticket.userCity,
        drawDate: new Date().toISOString()
      });

      await addDoc(collection(db, 'winners'), {
        drawId: draw.id,
        drawTitle: draw.title,
        ticketNumber: ticket.ticketNumber,
        winnerUid: ticket.userUid,
        winnerName: ticket.userName,
        winnerMaskedMobile: ticket.userMobileMasked,
        winnerCity: ticket.userCity,
        prizeAmount: draw.prizeAmount,
        drawDate: new Date().toISOString()
      });

      await addDoc(collection(db, 'notifications'), {
        title: '🏆 Lucky Draw Winner Announced!',
        body: `Winner for ${draw.title}: ${ticket.userName} (#${String(ticket.ticketNumber).padStart(3, '0')}) won ${draw.prizeAmount}!`,
        type: 'winner',
        createdAt: new Date().toISOString()
      });

      setMsg({ type: 'success', text: `Winner confirmed & declared: ${ticket.userName} (#${String(ticket.ticketNumber).padStart(3, '0')})` });
      setWinnerModalDraw(null);
      setManualTicketNumber('');
      setTimeout(() => setMsg(null), 3000);
    } catch (err: any) {
      console.error(err);
      setMsg({ type: 'error', text: 'Failed to declare winner.' });
    } finally {
      setIsPublishingWinner(false);
    }
  };

  // Grant Coins to user
  const handleGrantCoins = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserUid) return;

    try {
      const userRef = doc(db, 'users', selectedUserUid);
      await updateDoc(userRef, {
        coinBalance: increment(grantAmount)
      });

      await addDoc(collection(db, 'coinTransactions'), {
        userUid: selectedUserUid,
        amount: grantAmount,
        type: 'admin_grant',
        description: `Admin Granted +${grantAmount} Coins`,
        createdAt: new Date().toISOString()
      });

      setMsg({ type: 'success', text: `Granted ${grantAmount} Coins to user!` });
      setTimeout(() => setMsg(null), 3000);
    } catch (err: any) {
      console.error(err);
      setMsg({ type: 'error', text: 'Failed to grant coins.' });
    }
  };

  // Toggle user ban
  const handleToggleBan = async (user: UserProfile) => {
    try {
      const newStatus = !user.isBanned;
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        isBanned: newStatus
      });

      setMsg({ type: 'success', text: `User ${user.displayName} ${newStatus ? 'Banned' : 'Unbanned'}!` });
      setTimeout(() => setMsg(null), 3000);
    } catch (err: any) {
      console.error(err);
      setMsg({ type: 'error', text: 'Failed to update user status.' });
    }
  };

  // Save Settings
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'settings', 'app_config'), {
        youtubeLiveUrl,
        isLiveActive,
        dailySpinLimit,
        announcement,
        updatedAt: new Date().toISOString()
      });

      setMsg({ type: 'success', text: 'Settings saved successfully!' });
      setTimeout(() => setMsg(null), 3000);
    } catch (err: any) {
      console.error(err);
      setMsg({ type: 'error', text: 'Failed to save settings.' });
    }
  };

  // Filter users by search
  const filteredUsers = users.filter((u) => {
    const term = userSearch.toLowerCase();
    return (
      u.displayName?.toLowerCase().includes(term) ||
      u.email?.toLowerCase().includes(term) ||
      u.mobileNumber?.toLowerCase().includes(term) ||
      u.city?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-orange-500" />
            <h1 className="text-2xl font-black italic uppercase text-white tracking-tight">ADMIN CONTROL PANEL</h1>
            <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 font-mono text-[10px] font-bold uppercase">
              Superadmin
            </span>
          </div>
          <p className="text-white/60 text-xs font-mono mt-1">Manage draws, manual winner confirmation, coin grants, user accounts & broadcast settings</p>
        </div>
      </div>

      {msg && (
        <div className={`p-4 rounded-2xl font-mono text-xs font-bold border ${
          msg.type === 'success' 
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' 
            : 'bg-red-500/10 border-red-500/30 text-red-400'
        }`}>
          {msg.text}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-white/10 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('draws')}
          className={`px-4 py-2 rounded-xl text-xs font-mono font-bold uppercase tracking-wider transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'draws' ? 'bg-orange-600 text-black font-black' : 'bg-white/5 text-white/60 hover:text-white'
          }`}
        >
          <Trophy className="w-4 h-4" /> Lucky Draws
        </button>
        <button
          onClick={() => setActiveTab('coins')}
          className={`px-4 py-2 rounded-xl text-xs font-mono font-bold uppercase tracking-wider transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'coins' ? 'bg-orange-600 text-black font-black' : 'bg-white/5 text-white/60 hover:text-white'
          }`}
        >
          <Coins className="w-4 h-4" /> Grant Coins
        </button>
        <button
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 rounded-xl text-xs font-mono font-bold uppercase tracking-wider transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'users' ? 'bg-orange-600 text-black font-black' : 'bg-white/5 text-white/60 hover:text-white'
          }`}
        >
          <Users className="w-4 h-4" /> User Management
        </button>
        <button
          onClick={() => setActiveTab('settings')}
          className={`px-4 py-2 rounded-xl text-xs font-mono font-bold uppercase tracking-wider transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'settings' ? 'bg-orange-600 text-black font-black' : 'bg-white/5 text-white/60 hover:text-white'
          }`}
        >
          <Settings className="w-4 h-4" /> App Settings
        </button>
      </div>

      {/* Tab 1: Lucky Draws Manager */}
      {activeTab === 'draws' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Create Form */}
          <div className="bg-black/60 border border-white/10 backdrop-blur-md rounded-3xl p-6 space-y-4">
            <h3 className="font-mono font-black uppercase text-white text-xs tracking-wider flex items-center gap-2">
              <Plus className="w-4 h-4 text-orange-400" /> Create New Lucky Draw
            </h3>

            <form onSubmit={handleCreateDraw} className="space-y-3">
              <div>
                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">Draw Type Category</label>
                <select
                  value={newDrawType}
                  onChange={(e) => setNewDrawType(e.target.value as 'daily' | 'weekly' | 'monthly')}
                  className="w-full bg-black/80 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500 font-mono font-bold cursor-pointer"
                >
                  <option value="daily">📅 Daily Lucky Draw</option>
                  <option value="weekly">🗓️ Weekly Super Draw</option>
                  <option value="monthly">🏆 Monthly Mega Jackpot</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">Draw Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Daily Draw #102"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">Total Tickets</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    placeholder="e.g. 99, 999, 1000"
                    value={newTotalTickets}
                    onChange={(e) => {
                      const next = sanitizeWholeNumberInput(e.target.value);
                      if (next !== null) setNewTotalTickets(next);
                    }}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">Ticket Price (Coins)</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    required
                    placeholder="Enter price"
                    value={newTicketPriceCoins}
                    onChange={(e) => {
                      const next = sanitizeWholeNumberInput(e.target.value);
                      if (next !== null) setNewTicketPriceCoins(next);
                    }}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">Prize Amount</label>
                <input
                  type="text"
                  required
                  placeholder="Enter prize amount"
                  value={newPrizeAmount}
                  onChange={(e) => setNewPrizeAmount(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500 font-mono"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-orange-600 hover:bg-orange-500 text-black font-black uppercase tracking-widest rounded-2xl text-xs transition shadow-[0_0_15px_rgba(234,88,12,0.4)] cursor-pointer"
              >
                Launch Lucky Draw
              </button>
            </form>
          </div>

          {/* List of Draws */}
          <div className="lg:col-span-2 bg-black/60 border border-white/10 backdrop-blur-md rounded-3xl p-6 space-y-4">
            <h3 className="font-mono font-black uppercase text-white text-xs tracking-wider">Active & Past Lucky Draws ({draws.length})</h3>

            <div className="space-y-3 max-h-[450px] overflow-y-auto pr-1">
              {draws.map((d) => (
                <div key={d.id} className="p-4 bg-white/5 border border-white/10 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-white text-sm">{d.title}</span>
                      <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase tracking-wider ${
                        d.status === 'active' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-white/10 text-white/40'
                      }`}>
                        {d.status.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-white/60 font-mono mt-1">
                      Total Tickets: <strong className="text-orange-400">{d.totalTickets}</strong> (Sold: {d.soldTickets}) | Ticket Price: <strong className="text-amber-300">{d.ticketPriceCoins ?? 0} Coins</strong> | Prize: <strong className="text-white">{d.prizeAmount || '—'}</strong>
                    </p>
                    {d.winnerName && (
                      <p className="text-amber-400 font-mono font-bold mt-1 flex items-center gap-1">
                        🏆 Winner: {d.winnerName} (#{String(d.winnerTicketNumber).padStart(3, '0')})
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEditDraw(d)}
                      className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white font-bold uppercase tracking-wider rounded-xl transition text-xs flex items-center gap-1.5 cursor-pointer font-mono border border-white/15"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    {d.status === 'active' && (
                      <button
                        onClick={() => handleOpenWinnerModal(d)}
                        className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black uppercase tracking-wider rounded-xl transition text-xs shrink-0 shadow-[0_0_12px_rgba(245,158,11,0.5)] flex items-center gap-1.5 cursor-pointer font-mono"
                      >
                        <Trophy className="w-4 h-4 text-slate-950" />
                        <span>Confirm Winner</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Master Spreadsheet (Admin View) */}
          <div className="lg:col-span-3 mt-4">
            <div className="mb-3">
              <h3 className="font-mono font-black uppercase text-white text-sm tracking-wider flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-400" /> ADMIN MASTER TICKET SPREADSHEET (UNMASKED FULL DATA)
              </h3>
              <p className="text-xs text-white/50">
                Consolidated Excel-style table with full unmasked user names, mobile numbers, ticket numbers, search, filters, and export tools.
              </p>
            </div>
            <LuckyDrawSpreadsheet
              tickets={allTickets}
              draws={draws}
              isAdmin={true}
              onDeclareWinner={(drawId) => {
                const parentDraw = draws.find((d) => d.id === drawId);
                if (parentDraw) {
                  handleOpenWinnerModal(parentDraw);
                }
              }}
            />
          </div>
        </div>
      )}

      {/* Tab 2: Coin Control */}
      {activeTab === 'coins' && (
        <div className="bg-black/60 border border-white/10 backdrop-blur-md rounded-3xl p-6 max-w-xl mx-auto space-y-4">
          <h3 className="font-mono font-black uppercase text-white text-xs tracking-wider flex items-center gap-2">
            <Coins className="w-4 h-4 text-orange-400" /> Coin Grant / Adjuster
          </h3>

          <form onSubmit={handleGrantCoins} className="space-y-4">
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">Select User</label>
              <select
                value={selectedUserUid}
                onChange={(e) => setSelectedUserUid(e.target.value)}
                required
                className="w-full bg-black/80 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-orange-500 font-mono font-bold cursor-pointer"
              >
                <option value="">-- Choose User --</option>
                {users.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName || 'User'} ({u.mobileNumber || u.email || 'No Mobile'}) - Balance: {u.coinBalance || 0} Coins
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">Coins to Add</label>
              <input
                type="number"
                min={1}
                value={grantAmount}
                onChange={(e) => setGrantAmount(parseInt(e.target.value) || 10)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-orange-500 font-mono font-bold"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-black font-black uppercase tracking-widest rounded-2xl text-xs transition shadow-[0_0_15px_rgba(16,185,129,0.4)] cursor-pointer"
            >
              Grant Coins Now
            </button>
          </form>
        </div>
      )}

      {/* Tab 3: User Management */}
      {activeTab === 'users' && (
        <div className="bg-black/60 border border-white/10 backdrop-blur-md rounded-3xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <h3 className="font-mono font-black uppercase text-white text-xs tracking-wider flex items-center gap-2">
              <Users className="w-4 h-4 text-orange-400" /> Registered Users ({users.length})
            </h3>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search user name, mobile..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500 font-mono"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs text-white/80">
              <thead>
                <tr className="border-b border-white/10 text-white/40 uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-3">User</th>
                  <th className="py-2.5 px-3">Mobile</th>
                  <th className="py-2.5 px-3">City</th>
                  <th className="py-2.5 px-3">Coin Balance</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredUsers.map((u) => (
                  <tr key={u.uid} className="hover:bg-white/5 transition">
                    <td className="py-3 px-3 font-bold text-white flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-amber-400 to-orange-500 text-black font-black text-[10px] flex items-center justify-center">
                        {u.displayName?.charAt(0).toUpperCase() || 'U'}
                      </div>
                      <span>{u.displayName || 'Anonymous'}</span>
                    </td>
                    <td className="py-3 px-3">{u.mobileNumber || 'N/A'}</td>
                    <td className="py-3 px-3">{u.city || 'N/A'}</td>
                    <td className="py-3 px-3 text-amber-400 font-bold">{u.coinBalance || 0} Coins</td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded text-[9px] uppercase font-bold ${
                        u.role === 'admin' ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' : 'bg-white/10 text-white/50'
                      }`}>
                        {u.role || 'user'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => handleToggleBan(u)}
                        className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase transition flex items-center gap-1 ml-auto cursor-pointer ${
                          u.isBanned 
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30' 
                            : 'bg-red-500/20 text-red-300 border border-red-500/30 hover:bg-red-500/30'
                        }`}
                      >
                        {u.isBanned ? <CheckCircle className="w-3 h-3" /> : <Ban className="w-3 h-3" />}
                        <span>{u.isBanned ? 'Unban' : 'Ban'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: App Settings */}
      {activeTab === 'settings' && (
        <div className="bg-black/60 border border-white/10 backdrop-blur-md rounded-3xl p-6 max-w-xl mx-auto space-y-4">
          <h3 className="font-mono font-black uppercase text-white text-xs tracking-wider flex items-center gap-2">
            <Settings className="w-4 h-4 text-orange-400" /> Global App Settings
          </h3>

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">YouTube Live Broadcast URL / Embed</label>
              <input
                type="text"
                value={youtubeLiveUrl}
                onChange={(e) => setYoutubeLiveUrl(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">Announcement Title</label>
              <input
                type="text"
                value={announcement}
                onChange={(e) => setAnnouncement(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500 font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">Daily Spin Limit</label>
                <input
                  type="number"
                  min={1}
                  value={dailySpinLimit}
                  onChange={(e) => setDailySpinLimit(parseInt(e.target.value) || 3)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">Live Status</label>
                <button
                  type="button"
                  onClick={() => setIsLiveActive(!isLiveActive)}
                  className={`w-full py-2.5 rounded-xl text-xs font-mono font-bold uppercase tracking-wider transition cursor-pointer ${
                    isLiveActive ? 'bg-red-600 text-white' : 'bg-white/10 text-white/40'
                  }`}
                >
                  {isLiveActive ? '🔴 Broadcast LIVE' : '📹 Broadcast Offline'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-orange-600 hover:bg-orange-500 text-black font-black uppercase tracking-widest rounded-2xl text-xs transition shadow-[0_0_15px_rgba(234,88,12,0.4)] cursor-pointer"
            >
              Save App Configuration
            </button>
          </form>
        </div>
      )}

      {/* Manual Winning Ticket Confirmation Modal */}
      {winnerModalDraw && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in">
          <form
            onSubmit={handleConfirmManualWinner}
            className="bg-slate-900 border border-slate-700/80 rounded-3xl max-w-lg w-full p-6 text-white shadow-2xl relative overflow-hidden font-sans"
          >
            <button
              type="button"
              onClick={() => {
                if (!isPublishingWinner) {
                  setWinnerModalDraw(null);
                  setManualTicketNumber('');
                  setManualWinnerError(null);
                }
              }}
              disabled={isPublishingWinner}
              className="absolute top-4 right-4 p-2 text-white/40 hover:text-white rounded-xl hover:bg-white/10 transition cursor-pointer disabled:opacity-30"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="mb-4 text-center">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[10px] font-mono font-bold uppercase tracking-widest mb-2">
                <Trophy className="w-3.5 h-3.5 text-amber-400" /> MANUAL WINNER CONFIRMATION
              </div>
              <h2 className="text-xl font-black italic uppercase text-white">
                {winnerModalDraw.title}
              </h2>
              <p className="text-slate-400 text-xs font-mono mt-1">
                Enter the winning ticket number manually from {winnerModalTickets.length} sold ticket(s).
              </p>
            </div>

            {/* Manual Ticket Number Input & Live Lookup Preview */}
            <div className="p-5 bg-slate-950 border border-slate-800 rounded-2xl my-4 space-y-4">
              <div>
                <label className="block text-[10px] font-mono font-bold uppercase tracking-widest text-slate-400 mb-2">
                  Winning Ticket Number
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  placeholder="Enter ticket number (e.g. 7 or 007)"
                  value={manualTicketNumber}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '' || /^\d+$/.test(raw)) {
                      setManualTicketNumber(raw);
                      setManualWinnerError(null);
                    }
                  }}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-center text-2xl font-mono font-black tracking-widest text-amber-300 placeholder:text-slate-600 placeholder:text-xs placeholder:font-bold placeholder:tracking-normal focus:outline-none focus:border-amber-400"
                />
              </div>

              {parsedManualTicketNumber !== null && !matchedManualTicket && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-300 text-xs font-mono font-bold text-center">
                  Ticket #{String(parsedManualTicketNumber).padStart(3, '0')} was not found among sold tickets for this draw.
                </div>
              )}

              {manualWinnerError && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-300 text-xs font-mono font-bold text-center">
                  {manualWinnerError}
                </div>
              )}

              {matchedManualTicket && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl space-y-1 text-left font-mono text-xs animate-in zoom-in-95 duration-200">
                  <div className="flex items-center justify-between text-emerald-300 font-bold pb-1 mb-1 border-b border-emerald-500/20">
                    <span className="flex items-center gap-1.5">
                      <Check className="w-4 h-4" />
                      <span>SELECTED WINNER</span>
                    </span>
                    <span className="text-sm font-black">
                      #{String(matchedManualTicket.ticketNumber).padStart(3, '0')}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-slate-300">
                    <span>Winner Name:</span>
                    <strong className="text-white text-sm">{matchedManualTicket.userName}</strong>
                  </div>
                  <div className="flex justify-between items-center text-slate-300">
                    <span>Mobile Number:</span>
                    <strong className="text-amber-300">{matchedManualTicket.userMobile}</strong>
                  </div>
                  <div className="flex justify-between items-center text-slate-300">
                    <span>City / Location:</span>
                    <strong className="text-slate-200">{matchedManualTicket.userCity || 'N/A'}</strong>
                  </div>
                  <div className="flex justify-between items-center text-slate-300 border-t border-slate-800 pt-1 mt-1">
                    <span>Prize Award:</span>
                    <strong className="text-emerald-400 font-bold">{winnerModalDraw.prizeAmount || '—'}</strong>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-slate-400">
                  Or Choose From Sold Tickets ({winnerModalTickets.length})
                </p>
                <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                  {[...winnerModalTickets]
                    .sort((a, b) => a.ticketNumber - b.ticketNumber)
                    .map((t) => {
                      const isSelected = matchedManualTicket?.id === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setManualTicketNumber(String(t.ticketNumber));
                            setManualWinnerError(null);
                          }}
                          className={`w-full px-3 py-2 rounded-xl border text-left font-mono text-xs transition flex items-center justify-between gap-2 cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-500/20 border-emerald-400/60 text-white'
                              : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-amber-300 font-black shrink-0">
                              #{String(t.ticketNumber).padStart(3, '0')}
                            </span>
                            <span className="truncate font-bold text-white">{t.userName}</span>
                          </div>
                          <span className="text-[10px] text-slate-400 shrink-0">{t.userMobile}</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                disabled={isPublishingWinner}
                onClick={() => {
                  setWinnerModalDraw(null);
                  setManualTicketNumber('');
                  setManualWinnerError(null);
                }}
                className="px-4 py-3 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-mono font-bold text-xs uppercase tracking-wider rounded-xl transition cursor-pointer border border-slate-700"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={!matchedManualTicket || isPublishingWinner}
                className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black font-mono text-xs uppercase tracking-wider rounded-xl shadow-[0_0_15px_rgba(16,185,129,0.5)] transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trophy className="w-4 h-4 text-slate-950" />
                <span>{isPublishingWinner ? 'Publishing...' : 'Confirm & Publish Winner'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Edit Lucky Draw Modal */}
      {editingDraw && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in">
          <form
            onSubmit={handleSaveEditDraw}
            className="bg-slate-900 border border-slate-700/80 rounded-3xl max-w-md w-full p-6 text-white shadow-2xl relative space-y-4 font-sans"
          >
            <button
              type="button"
              disabled={isSavingEdit}
              onClick={() => setEditingDraw(null)}
              className="absolute top-4 right-4 p-2 text-white/40 hover:text-white rounded-xl hover:bg-white/10 transition cursor-pointer disabled:opacity-30"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <h2 className="text-lg font-black italic uppercase text-white flex items-center gap-2">
                <Pencil className="w-4 h-4 text-orange-400" />
                <span>Edit Lucky Draw</span>
              </h2>
              <p className="text-slate-400 text-xs font-mono mt-1">
                Change total tickets, ticket price, or prize amount directly.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">Draw Title</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">Total Tickets</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    placeholder="e.g. 99, 999, 1000"
                    value={editTotalTickets}
                    onChange={(e) => {
                      const next = sanitizeWholeNumberInput(e.target.value);
                      if (next !== null) setEditTotalTickets(next);
                    }}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">Ticket Price (Coins)</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    required
                    placeholder="Enter price"
                    value={editTicketPriceCoins}
                    onChange={(e) => {
                      const next = sanitizeWholeNumberInput(e.target.value);
                      if (next !== null) setEditTicketPriceCoins(next);
                    }}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-white/60 mb-1">Prize Amount</label>
                <input
                  type="text"
                  required
                  placeholder="Enter prize amount"
                  value={editPrizeAmount}
                  onChange={(e) => setEditPrizeAmount(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500 font-mono"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => setEditingDraw(null)}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-mono font-bold text-xs uppercase tracking-wider rounded-xl transition cursor-pointer border border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingEdit}
                className="flex-1 py-2.5 bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-black font-black font-mono text-xs uppercase tracking-wider rounded-xl transition cursor-pointer"
              >
                {isSavingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
