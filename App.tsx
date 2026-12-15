import React, { useState, useEffect, useMemo } from 'react';
import {
  ScrollView,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  StyleSheet,
  StatusBar,
  Platform,
  Share,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const COLORS = {
  bg: '#FAF8F5',
  card: '#FFFFFF',
  maroon: '#6D1D33',
  maroonLight: '#F9EEF1',
  gold: '#B6892B',
  green: '#0E8A4B',
  text: '#1C1B1A',
  muted: '#6E6A66',
  border: '#E8E3DC',
};

interface Weaver {
  id: string;
  name: string;
  looms: number;
  ratePerSaree: number;
}

interface Warp {
  id: string;
  weaverId: string;
  warpNumber: number;
  totalSarees: number;
  lotName: string;
}

interface Handover {
  id: string;
  weaverId: string;
  warpId: string;
  sareesCount: number;
  date: string;
  status: 'pending' | 'confirmed';
}

interface MaterialEntry {
  id: string;
  weaverId: string;
  itemName: string;
  weightKg: number;
  date: string;
}

interface PaymentEntry {
  id: string;
  weaverId: string;
  amount: number;
  note: string;
  date: string;
}

interface AppData {
  shopName: string;
  shopPin: string;
  weavers: Weaver[];
  warps: Warp[];
  handovers: Handover[];
  materials: MaterialEntry[];
  payments: PaymentEntry[];
}

const STORAGE_KEY = '@avvari_silks_ledger_v2';

const INITIAL_DATA: AppData = {
  shopName: 'Avvari Silks',
  shopPin: '1234',
  weavers: [{ id: 'w1', name: 'Chiru', looms: 1, ratePerSaree: 1400 }],
  warps: [{ id: 'wp1', weaverId: 'w1', warpNumber: 1, totalSarees: 40, lotName: 'Lot #1' }],
  handovers: [],
  materials: [],
  payments: [],
};

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected error' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#FFF' }}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: COLORS.maroon, marginBottom: 8 }}>
            Something went wrong
          </Text>
          <Text style={{ color: COLORS.text }}>{this.state.message}</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

function AvvariSilksApp() {
  const [data, setData] = useState<AppData>(INITIAL_DATA);
  const [loaded, setLoaded] = useState(false);

  const [mode, setMode] = useState<'shop' | 'weaver'>('shop');
  const [selectedWeaverId, setSelectedWeaverId] = useState<string>('w1');
  const [weaverScreen, setWeaverScreen] = useState<'home' | 'payments'>('home');
  const [shopTab, setShopTab] = useState<'weavers' | 'handovers' | 'materials'>('weavers');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalType, setModalType] = useState<
    | null
    | 'addWeaver'
    | 'assignWarp'
    | 'issueMaterial'
    | 'recordPayment'
    | 'handoverEntry'
    | 'pinPrompt'
    | 'settings'
    | 'switchWeaver'
    | 'backup'
  >(null);

  const [wName, setWName] = useState('');
  const [wLooms, setWLooms] = useState('1');
  const [wRate, setWRate] = useState('1400');

  const [formWeaverId, setFormWeaverId] = useState('w1');
  const [warpSarees, setWarpSarees] = useState('40');
  const [warpLot, setWarpLot] = useState('');

  const [matItem, setMatItem] = useState('Mulberry Silk Yarn');
  const [matKg, setMatKg] = useState('');

  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('Cash / UPI');

  const [handoverCount, setHandoverCount] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [newPin, setNewPin] = useState('');
  const [restoreText, setRestoreText] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw && mounted) {
          const parsed: AppData = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.weavers)) {
            setData(parsed);
            if (parsed.weavers.length > 0) {
              setSelectedWeaverId(parsed.weavers[0].id);
              setFormWeaverId(parsed.weavers[0].id);
            }
          }
        }
      } catch {
        // Use INITIAL_DATA
      } finally {
        if (mounted) setLoaded(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (loaded) {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {});
    }
  }, [data, loaded]);

  const weaverStats = useMemo(() => {
    const map: Record<
      string,
      {
        warpsCount: number;
        totalWarpSarees: number;
        confirmedSarees: number;
        pendingHandoverSarees: number;
        pendingWeavingSarees: number;
        earned: number;
        paid: number;
        balance: number;
        runningWarpTotal: number;
        runningWarpDone: number;
      }
    > = {};

    data.weavers.forEach((w) => {
      const wWarps = data.warps.filter((wp) => wp.weaverId === w.id);
      const totalWarpSarees = wWarps.reduce((sum, wp) => sum + wp.totalSarees, 0);

      const confirmedSarees = data.handovers
        .filter((h) => h.weaverId === w.id && h.status === 'confirmed')
        .reduce((sum, h) => sum + h.sareesCount, 0);

      const pendingHandoverSarees = data.handovers
        .filter((h) => h.weaverId === w.id && h.status === 'pending')
        .reduce((sum, h) => sum + h.sareesCount, 0);

      const latestWarp = wWarps[wWarps.length - 1];
      const latestWarpDone = latestWarp
        ? data.handovers
            .filter((h) => h.warpId === latestWarp.id && h.status === 'confirmed')
            .reduce((sum, h) => sum + h.sareesCount, 0)
        : 0;

      const earned = confirmedSarees * w.ratePerSaree;
      const paid = data.payments
        .filter((p) => p.weaverId === w.id)
        .reduce((sum, p) => sum + p.amount, 0);

      map[w.id] = {
        warpsCount: wWarps.length,
        totalWarpSarees,
        confirmedSarees,
        pendingHandoverSarees,
        pendingWeavingSarees: Math.max(0, totalWarpSarees - confirmedSarees),
        earned,
        paid,
        balance: earned - paid,
        runningWarpTotal: latestWarp ? latestWarp.totalSarees : 0,
        runningWarpDone: latestWarpDone,
      };
    });

    return map;
  }, [data]);

  const shopTotals = useMemo(() => {
    let totalPayable = 0;
    let totalConfirmedSarees = 0;
    let totalPendingWeaving = 0;

    Object.values(weaverStats).forEach((s) => {
      totalPayable += s.balance;
      totalConfirmedSarees += s.confirmedSarees;
      totalPendingWeaving += s.pendingWeavingSarees;
    });

    const totalMaterialKg = data.materials.reduce((sum, m) => sum + m.weightKg, 0);
    const confirmedEntries = data.handovers.filter((h) => h.status === 'confirmed').length;

    return {
      totalPayable,
      totalConfirmedSarees,
      confirmedEntries,
      totalPendingWeaving,
      totalMaterialKg,
    };
  }, [weaverStats, data]);

  const activeWeaver = data.weavers.find((w) => w.id === selectedWeaverId) || data.weavers[0];
  const activeStats = activeWeaver ? weaverStats[activeWeaver.id] : null;

  const todayStr = () => {
    const d = new Date();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const formatINR = (val: number) => {
    try {
      return `₹${Math.round(val).toLocaleString('en-IN')}`;
    } catch {
      return `₹${Math.round(val)}`;
    }
  };

  const handleAddWeaver = () => {
    if (!wName.trim()) return Alert.alert('Required', 'Enter weaver name');
    const newW: Weaver = {
      id: 'w_' + Date.now(),
      name: wName.trim(),
      looms: Math.max(1, parseInt(wLooms, 10) || 1),
      ratePerSaree: Math.max(0, parseInt(wRate, 10) || 1400),
    };
    setData((prev) => ({ ...prev, weavers: [...prev.weavers, newW] }));
    setWName('');
    setModalType(null);
  };

  const handleAssignWarp = () => {
    const count = parseInt(warpSarees, 10);
    if (!count || count <= 0) return Alert.alert('Invalid', 'Enter valid sarees count');
    const existingCount = data.warps.filter((w) => w.weaverId === formWeaverId).length;
    const newWarp: Warp = {
      id: 'wp_' + Date.now(),
      weaverId: formWeaverId,
      warpNumber: existingCount + 1,
      totalSarees: count,
      lotName: warpLot.trim() || `Warp #${existingCount + 1}`,
    };
    setData((prev) => ({ ...prev, warps: [...prev.warps, newWarp] }));
    setWarpLot('');
    setModalType(null);
  };

  const handleIssueMaterial = () => {
    const kg = parseFloat(matKg);
    if (!kg || kg <= 0) return Alert.alert('Invalid', 'Enter weight in kg');
    const entry: MaterialEntry = {
      id: 'm_' + Date.now(),
      weaverId: formWeaverId,
      itemName: matItem.trim() || 'Yarn / Zari',
      weightKg: kg,
      date: todayStr(),
    };
    setData((prev) => ({ ...prev, materials: [entry, ...prev.materials] }));
    setMatKg('');
    setModalType(null);
  };

  const handleRecordPayment = () => {
    const amt = parseFloat(payAmount);
    if (!amt || amt <= 0) return Alert.alert('Invalid', 'Enter valid payment amount');
    const entry: PaymentEntry = {
      id: 'p_' + Date.now(),
      weaverId: formWeaverId,
      amount: amt,
      note: payNote.trim() || 'Payment',
      date: todayStr(),
    };
    setData((prev) => ({ ...prev, payments: [entry, ...prev.payments] }));
    setPayAmount('');
    setModalType(null);
  };

  const handleWeaverHandover = () => {
    if (!activeWeaver) return;
    const count = parseInt(handoverCount, 10);
    if (!count || count <= 0) return Alert.alert('Invalid', 'Enter number of sarees');
    const weaverWarps = data.warps.filter((wp) => wp.weaverId === activeWeaver.id);
    const latestWarp = weaverWarps[weaverWarps.length - 1];
    if (!latestWarp) return Alert.alert('No Warp', 'No running warp assigned yet.');

    const entry: Handover = {
      id: 'h_' + Date.now(),
      weaverId: activeWeaver.id,
      warpId: latestWarp.id,
      sareesCount: count,
      date: todayStr(),
      status: 'pending',
    };
    setData((prev) => ({ ...prev, handovers: [entry, ...prev.handovers] }));
    setHandoverCount('');
    setModalType(null);
    Alert.alert('Submitted', `${count} sarees submitted. Shop owner will verify receipt.`);
  };

  const confirmHandover = (handoverId: string) => {
    setData((prev) => ({
      ...prev,
      handovers: prev.handovers.map((h) => (h.id === handoverId ? { ...h, status: 'confirmed' } : h)),
    }));
  };

  const unlockShopView = () => {
    if (pinInput === data.shopPin) {
      setMode('shop');
      setPinInput('');
      setModalType(null);
    } else {
      Alert.alert('Wrong PIN', 'Please enter the correct Shop Owner PIN.');
    }
  };

  const shareBackup = async () => {
    try {
      await Share.share({
        message: JSON.stringify(data),
        title: 'Avvari Silks Backup',
      });
    } catch {
      Alert.alert('Error', 'Could not share backup');
    }
  };

  const handleRestoreBackup = () => {
    try {
      const parsed = JSON.parse(restoreText.trim());
      if (parsed && Array.isArray(parsed.weavers)) {
        setData(parsed);
        setRestoreText('');
        setModalType(null);
        Alert.alert('Restored', 'Backup data restored successfully.');
      } else {
        Alert.alert('Invalid Backup', 'The text is not a valid Avvari Silks backup.');
      }
    } catch {
      Alert.alert('Invalid Backup', 'Could not read backup JSON text.');
    }
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        {mode === 'weaver' && weaverScreen === 'payments' ? (
          <TouchableOpacity onPress={() => setWeaverScreen('home')} style={styles.backBtn}>
            <Text style={{ fontSize: 22, color: COLORS.text, fontWeight: '700' }}>←</Text>
          </TouchableOpacity>
        ) : null}
        <View style={styles.logoMark}>
          <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>AS</Text>
        </View>
        <Text style={styles.brandTitle} numberOfLines={1}>
          {data.shopName}
        </Text>
      </View>

      {mode === 'shop' ? (
        <TouchableOpacity
          style={styles.rolePillShop}
          onPress={() => {
            setWeaverScreen('home');
            setMode('weaver');
          }}
        >
          <Text style={styles.rolePillShopText}>Weaver Side →</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={styles.rolePillWeaver}
          onPress={() => {
            setPinInput('');
            setModalType('pinPrompt');
          }}
        >
          <Text style={styles.rolePillWeaverText}>🔒 Shop View</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const renderShopLedger = () => {
    const filteredWeavers = data.weavers.filter((w) =>
      w.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
    const pendingHandoversCount = data.handovers.filter((h) => h.status === 'pending').length;

    return (
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>Shop Owner Ledger</Text>
        <Text style={styles.pageSubtitle}>
          Verify weaver saree handovers, assign warps, track yarn/zari material, and record payments.
        </Text>

        <View style={styles.actionGrid}>
          <TouchableOpacity style={styles.btnPrimary} onPress={() => setModalType('addWeaver')}>
            <Text style={styles.btnPrimaryText}>+ Add Weaver</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnOutline}
            onPress={() => {
              if (data.weavers.length) setFormWeaverId(data.weavers[0].id);
              setModalType('assignWarp');
            }}
          >
            <Text style={styles.btnOutlineText}>Assign Warp</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnOutline}
            onPress={() => {
              if (data.weavers.length) setFormWeaverId(data.weavers[0].id);
              setModalType('issueMaterial');
            }}
          >
            <Text style={styles.btnOutlineText}>+ Issue Material</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnOutline}
            onPress={() => {
              if (data.weavers.length) setFormWeaverId(data.weavers[0].id);
              setModalType('recordPayment');
            }}
          >
            <Text style={styles.btnOutlineText}>+ Record Payment</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnOutline}
            onPress={() => {
              setNewPin(data.shopPin);
              setModalType('settings');
            }}
          >
            <Text style={styles.btnOutlineText}>PIN & Settings</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.btnOutline} onPress={() => setModalType('backup')}>
            <Text style={styles.btnOutlineText}>Backup</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <View style={[styles.summaryCell, styles.borderRight, styles.borderBottom]}>
              <Text style={styles.summaryLabel}>Balance Payable</Text>
              <Text style={[styles.summaryValue, { color: COLORS.gold }]}>
                {formatINR(shopTotals.totalPayable)}
              </Text>
              <Text style={styles.summarySub}>Across {data.weavers.length} weavers</Text>
            </View>
            <View style={[styles.summaryCell, styles.borderBottom]}>
              <Text style={styles.summaryLabel}>Confirmed Shop Sarees</Text>
              <Text style={styles.summaryValue}>{shopTotals.totalConfirmedSarees} pcs</Text>
              <Text style={styles.summarySub}>{shopTotals.confirmedEntries} handover entries</Text>
            </View>
          </View>

          <View style={styles.summaryRow}>
            <View style={[styles.summaryCell, styles.borderRight]}>
              <Text style={styles.summaryLabel}>Pending Weaving Sarees</Text>
              <Text style={[styles.summaryValue, { color: COLORS.maroon }]}>
                {shopTotals.totalPendingWeaving} pcs
              </Text>
              <Text style={styles.summarySub}>Across {data.warps.length} total warps</Text>
            </View>
            <View style={styles.summaryCell}>
              <Text style={styles.summaryLabel}>Raw Material Issued</Text>
              <Text style={styles.summaryValue}>{shopTotals.totalMaterialKg} kg</Text>
              <Text style={styles.summarySub}>{data.materials.length} material entries</Text>
            </View>
          </View>
        </View>

        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tabBtn, shopTab === 'weavers' && styles.tabBtnActive]}
            onPress={() => setShopTab('weavers')}
          >
            <Text style={[styles.tabText, shopTab === 'weavers' && styles.tabTextActive]}>
              Weavers ({data.weavers.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, shopTab === 'handovers' && styles.tabBtnActive]}
            onPress={() => setShopTab('handovers')}
          >
            <Text style={[styles.tabText, shopTab === 'handovers' && styles.tabTextActive]}>
              Handovers ({pendingHandoversCount > 0 ? `${pendingHandoversCount} new` : data.handovers.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, shopTab === 'materials' && styles.tabBtnActive]}
            onPress={() => setShopTab('materials')}
          >
            <Text style={[styles.tabText, shopTab === 'materials' && styles.tabTextActive]}>
              Materials ({data.materials.length})
            </Text>
          </TouchableOpacity>
        </View>

        {shopTab === 'weavers' && (
          <>
            <View style={styles.searchBox}>
              <TextInput
                style={styles.searchInput}
                placeholder="Search weaver..."
                placeholderTextColor={COLORS.muted}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            <View style={styles.tableCard}>
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { flex: 1.5 }]}>Weaver & Looms</Text>
                <Text style={[styles.th, { flex: 0.7, textAlign: 'center' }]}>Warps</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'center' }]}>Running</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Recd./Total</Text>
              </View>

              {filteredWeavers.map((w) => {
                const st = weaverStats[w.id];
                return (
                  <TouchableOpacity
                    key={w.id}
                    style={styles.tableRow}
                    onPress={() => {
                      setSelectedWeaverId(w.id);
                      setWeaverScreen('home');
                      setMode('weaver');
                    }}
                  >
                    <View style={{ flex: 1.5 }}>
                      <Text style={styles.weaverRowName}>{w.name}</Text>
                      <Text style={styles.weaverRowSub}>
                        {w.looms} · {formatINR(w.ratePerSaree)}/saree
                      </Text>
   
