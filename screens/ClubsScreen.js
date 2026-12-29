import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, TextInput, Animated 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { usePressAnimation } from '../lib/AnimatedCard';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

/** Club card — extracted to safely host hooks for Approve / Reject / tap */
function ClubCard({ item, isSuperAdmin, processingId, onTap, onApprove, onReject }) {
  const cardPress = usePressAnimation(0.98);
  const approvePress = usePressAnimation(0.95);
  const rejectPress = usePressAnimation(0.95);

  const uni = item.university?.short_name || item.university?.name || '';
  const isPending = item.status === 'pending_approval';
  const isRejected = item.status === 'rejected';

  return (
    <Animated.View style={[styles.card, { transform: [{ scale: cardPress.scale }] }]}>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onTap}
        onPressIn={cardPress.onPressIn}
        onPressOut={cardPress.onPressOut}
      >
        <View style={styles.cardHeader}>
          <View style={styles.iconBadge}>
            <Text style={styles.iconText}>🏛️</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.category}>📌 {item.category}</Text>
            {uni ? <Text style={styles.uniText}>🏫 {uni}</Text> : null}
          </View>
          {isPending && (
            <View style={styles.pendingBadge}>
              <Text style={styles.pendingBadgeText}>⏳ Pending</Text>
            </View>
          )}
          {isRejected && (
            <View style={styles.rejectedBadge}>
              <Text style={styles.rejectedBadgeText}>❌ Rejected</Text>
            </View>
          )}
        </View>
        {item.description ? (
          <Text style={styles.desc} numberOfLines={2}>{item.description}</Text>
        ) : null}
      </TouchableOpacity>

      {isSuperAdmin && isPending && (
        <View style={styles.approvalRow}>
          <AnimatedTouchable
            style={[styles.rejectBtn, { transform: [{ scale: rejectPress.scale }] }]}
            onPress={onReject}
            onPressIn={rejectPress.onPressIn}
            onPressOut={rejectPress.onPressOut}
            activeOpacity={0.9}
            disabled={processingId === item.id}
          >
            <Text style={styles.rejectBtnText}>Reject</Text>
          </AnimatedTouchable>
          <AnimatedTouchable
            style={[styles.approveBtn, { transform: [{ scale: approvePress.scale }] }]}
            onPress={onApprove}
            onPressIn={approvePress.onPressIn}
            onPressOut={approvePress.onPressOut}
            activeOpacity={0.9}
            disabled={processingId === item.id}
          >
            {processingId === item.id ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.approveBtnText}>Approve</Text>
            )}
          </AnimatedTouchable>
        </View>
      )}

      {!isPending && (
        <Text style={styles.viewMore}>Tap to view details & members →</Text>
      )}
    </Animated.View>
  );
}

export default function ClubsScreen({ navigation }) {
  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [activeTab, setActiveTab] = useState('approved'); // 'approved' | 'pending'
  const [search, setSearch] = useState('');
  const [processingId, setProcessingId] = useState(null);

  // press scales
  const backPress = usePressAnimation(0.92);
  const addPress = usePressAnimation(0.93);
  const pendingTabPress = usePressAnimation(0.96);
  const approvedTabPress = usePressAnimation(0.96);

  useFocusEffect(
    React.useCallback(() => {
      fetchClubs();
    }, [])
  );

  async function fetchClubs() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: myProfile } = await supabase
        .from('profiles')
        .select('is_admin, is_super_admin')
        .eq('id', user.id)
        .single();

      const superAdmin = !!myProfile?.is_super_admin;
      const admin = !!(myProfile?.is_admin || myProfile?.is_super_admin);

      setIsSuperAdmin(superAdmin);
      setIsAdmin(admin);

      const { data: clubsData, error } = await supabase
        .from('clubs')
        .select(`
          *,
          university:university_id (name, short_name)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setClubs(clubsData || []);

      if (superAdmin && clubsData) {
        const pendingCount = clubsData.filter(c => c.status === 'pending_approval').length;
        if (pendingCount > 0) setActiveTab('pending');
      }
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleApprove(clubId) {
    setProcessingId(clubId);
    try {
      const { error } = await supabase
        .from('clubs')
        .update({ status: 'approved', rejection_reason: null })
        .eq('id', clubId);
      if (error) throw error;
      Alert.alert('Approved ✅', 'Club has been approved and is now visible to students.');
      fetchClubs();
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setProcessingId(null);
    }
  }

  function handleReject(clubId) {
    Alert.alert(
      'Reject Club',
      'Are you sure you want to reject this club proposal?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: async () => {
            setProcessingId(clubId);
            try {
              const { error } = await supabase
                .from('clubs')
                .update({ status: 'rejected', rejection_reason: 'Not approved by Super Admin' })
                .eq('id', clubId);
              if (error) throw error;
              Alert.alert('Rejected', 'Club proposal has been rejected.');
              fetchClubs();
            } catch (error) {
              Alert.alert('Error', error.message);
            } finally {
              setProcessingId(null);
            }
          }
        }
      ]
    );
  }

  const displayedClubs = clubs
    .filter(c => {
      if (activeTab === 'pending') return c.status === 'pending_approval';
      if (activeTab === 'approved') return c.status === 'approved' || c.status === 'rejected';
      return true;
    })
    .filter(c => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.category.toLowerCase().includes(q);
    });

  const renderClub = ({ item }) => (
    <ClubCard
      item={item}
      isSuperAdmin={isSuperAdmin}
      processingId={processingId}
      onTap={() => {
        if (item.status === 'approved' || isSuperAdmin) {
          navigation.navigate('ClubDetails', { club: item });
        }
      }}
      onApprove={() => handleApprove(item.id)}
      onReject={() => handleReject(item.id)}
    />
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <AnimatedTouchable
          onPress={() => navigation.goBack()}
          onPressIn={backPress.onPressIn}
          onPressOut={backPress.onPressOut}
          style={[styles.backBtn, { transform: [{ scale: backPress.scale }] }]}
          activeOpacity={0.9}
        >
          <Text style={styles.backBtnText}>← Back</Text>
        </AnimatedTouchable>
        <Text style={styles.headerTitle}>Clubs & Societies</Text>
        {isAdmin ? (
          <AnimatedTouchable
            onPress={() => navigation.navigate('CreateClub')}
            onPressIn={addPress.onPressIn}
            onPressOut={addPress.onPressOut}
            style={[styles.addBtn, { transform: [{ scale: addPress.scale }] }]}
            activeOpacity={0.9}
          >
            <Text style={styles.addBtnText}>+ Add</Text>
          </AnimatedTouchable>
        ) : (
          <View style={{ width: 55 }} />
        )}
      </View>

      {/* Super Admin Pending Tab */}
      {isSuperAdmin && (
        <View style={styles.tabRow}>
          <AnimatedTouchable
            style={[styles.tabBtn, activeTab === 'pending' && styles.tabBtnActive, { transform: [{ scale: pendingTabPress.scale }] }]}
            onPress={() => setActiveTab('pending')}
            onPressIn={pendingTabPress.onPressIn}
            onPressOut={pendingTabPress.onPressOut}
            activeOpacity={0.9}
          >
            <Text style={[styles.tabText, activeTab === 'pending' && styles.tabTextActive]}>
              ⏳ Pending ({clubs.filter(c => c.status === 'pending_approval').length})
            </Text>
          </AnimatedTouchable>
          <AnimatedTouchable
            style={[styles.tabBtn, activeTab === 'approved' && styles.tabBtnActive, { transform: [{ scale: approvedTabPress.scale }] }]}
            onPress={() => setActiveTab('approved')}
            onPressIn={approvedTabPress.onPressIn}
            onPressOut={approvedTabPress.onPressOut}
            activeOpacity={0.9}
          >
            <Text style={[styles.tabText, activeTab === 'approved' && styles.tabTextActive]}>
              ✅ All Clubs
            </Text>
          </AnimatedTouchable>
        </View>
      )}

      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search clubs by name or category..."
          placeholderTextColor="#94a3b8"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={displayedClubs}
          keyExtractor={(item) => item.id}
          renderItem={renderClub}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>
                {activeTab === 'pending' ? 'No pending club approvals.' : 'No clubs found yet.'}
              </Text>
              <Text style={styles.emptySub}>
                Moderators can submit new club proposals for Super Admin approval.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { 
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', 
    padding: 15, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', 
    paddingTop: Platform.OS === 'android' ? 40 : 15 
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  addBtn: { backgroundColor: '#f3e8ff', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 15 },
  addBtnText: { color: '#8b5cf6', fontWeight: 'bold', fontSize: 14 },
  tabRow: { flexDirection: 'row', backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  tabBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 10, marginHorizontal: 4, backgroundColor: '#f1f5f9' },
  tabBtnActive: { backgroundColor: '#ede9fe' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#64748b' },
  tabTextActive: { color: '#6d28d9', fontWeight: 'bold' },
  searchContainer: { padding: 15, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  searchInput: { backgroundColor: '#f1f5f9', borderRadius: 10, paddingHorizontal: 15, paddingVertical: 10, fontSize: 15, color: '#1e293b' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 15 },
  card: { backgroundColor: '#ffffff', padding: 15, borderRadius: 15, marginBottom: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  iconBadge: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#ede9fe', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  iconText: { fontSize: 22 },
  name: { fontSize: 16, fontWeight: 'bold', color: '#1e293b' },
  category: { fontSize: 12, color: '#6d28d9', marginTop: 2, fontWeight: '600' },
  uniText: { fontSize: 11, color: '#64748b', marginTop: 2 },
  pendingBadge: { backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  pendingBadgeText: { fontSize: 11, fontWeight: 'bold', color: '#92400e' },
  rejectedBadge: { backgroundColor: '#fee2e2', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  rejectedBadgeText: { fontSize: 11, fontWeight: 'bold', color: '#991b1b' },
  desc: { fontSize: 13, color: '#475569', lineHeight: 19, marginBottom: 8 },
  viewMore: { fontSize: 12, color: '#8b5cf6', fontWeight: 'bold', textAlign: 'right', marginTop: 4 },
  approvalRow: { flexDirection: 'row', marginTop: 10 },
  approveBtn: { flex: 1, backgroundColor: '#10b981', paddingVertical: 10, borderRadius: 10, alignItems: 'center', marginLeft: 6 },
  approveBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  rejectBtn: { flex: 1, backgroundColor: '#fee2e2', paddingVertical: 10, borderRadius: 10, alignItems: 'center', marginRight: 6 },
  rejectBtnText: { color: '#dc2626', fontWeight: 'bold', fontSize: 13 },
  emptyBox: { alignItems: 'center', marginTop: 60, paddingHorizontal: 30 },
  emptyTitle: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', marginBottom: 6 },
  emptySub: { fontSize: 13, color: '#64748b', textAlign: 'center' },
});