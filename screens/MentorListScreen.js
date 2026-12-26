import React, { useState, useEffect, useMemo } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  Alert, ActivityIndicator, TextInput, Modal, Platform, ScrollView, Image 
} from 'react-native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus, getEffectiveRole } from '../lib/academicStatus';
import { useSettings } from '../lib/SettingsContext';
import { calculateCompatibility } from '../lib/interests';

export default function MentorListScreen({ navigation }) {
  const { theme, darkMode } = useSettings();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageTitle, setPageTitle] = useState('Find People');
  const [currentUserId, setCurrentUserId] = useState(null);
  const [myProfileData, setMyProfileData] = useState(null);
  const [requestingIds, setRequestingIds] = useState([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [universities, setUniversities] = useState([]);
  const [selectedUniId, setSelectedUniId] = useState(null);
  const [selectedFaculty, setSelectedFaculty] = useState(null);
  const [uniModalVisible, setUniModalVisible] = useState(false);
  const [facultyModalVisible, setFacultyModalVisible] = useState(false);

  const [smartMode, setSmartMode] = useState(false);

  useEffect(() => {
    fetchUniversities();
    fetchTargetUsers();
  }, []);

  async function fetchUniversities() {
    try {
      const { data } = await supabase.from('universities').select('id, name, short_name').order('name');
      if (data) setUniversities(data);
    } catch (e) {
      console.log('fetchUniversities error:', e.message);
    }
  }

  async function fetchTargetUsers() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);

      const { data: myProfile } = await supabase
        .from('profiles')
        .select('role, account_type, academic_badge, interests, department, faculty, university_id, points')
        .eq('id', user.id)
        .single();

      setMyProfileData(myProfile || null);

      const myEffectiveRole = getEffectiveRole(
        myProfile?.role,
        myProfile?.account_type,
        myProfile?.academic_badge
      );

      let targetRoles = [];
      let title = 'Find People';

      if (myEffectiveRole === 'junior') {
        targetRoles = ['senior', 'teacher'];
        title = 'Find a Senior';
      } else if (myEffectiveRole === 'senior') {
        targetRoles = ['junior', 'teacher'];
        title = 'Find a Junior';
      } else if (myEffectiveRole === 'teacher') {
        targetRoles = ['junior', 'senior'];
        title = 'Browse Students';
      }
      setPageTitle(title);

      const { data, error } = await supabase
        .from('profiles')
        .select(`
          *,
          university:university_id (id, name, short_name, type)
        `)
        .in('role', targetRoles)
        .neq('id', user.id)
        .eq('is_approved', true)
        .eq('is_suspended', false)
        .order('points', { ascending: false });

      if (error) throw error;
      setUsers(data || []);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleConnect(receiverId) {
    try {
      setRequestingIds((prev) => [...prev, receiverId]);
      const { error } = await supabase
        .from('connections')
        .insert([{ sender_id: currentUserId, receiver_id: receiverId, status: 'pending' }]);

      if (error) {
        if (error.code === '23505') {
          Alert.alert('Already Sent', 'You have already sent a connection request.');
        } else throw error;
      } else {
        Alert.alert('Success', 'Connection request sent successfully!');
      }
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setRequestingIds((prev) => prev.filter((id) => id !== receiverId));
    }
  }

  const availableFaculties = [...new Set(users.map((u) => u.faculty).filter(Boolean))].sort();

  const processedUsers = useMemo(() => {
    let list = users.filter((u) => {
      const q = searchQuery.trim().toLowerCase();
      const displayName = (u.full_name || u.username || u.email || '').toLowerCase();
      const matchSearch = !q || displayName.includes(q);
      const matchUni = !selectedUniId || u.university_id === selectedUniId;
      const matchFaculty = !selectedFaculty || u.faculty === selectedFaculty;
      return matchSearch && matchUni && matchFaculty;
    });

    if (smartMode && myProfileData) {
      list = list
        .map((u) => ({ ...u, _compat: calculateCompatibility(myProfileData, u) }))
        .filter((u) => u._compat.percent > 0)
        .sort((a, b) => b._compat.score - a._compat.score);
    }

    return list;
  }, [users, searchQuery, selectedUniId, selectedFaculty, smartMode, myProfileData]);

  const selectedUniObj = universities.find((u) => u.id === selectedUniId);
  const uniButtonLabel = selectedUniObj ? selectedUniObj.short_name || selectedUniObj.name : 'All Universities';
  const facultyButtonLabel = selectedFaculty || 'All Faculties';
  const hasActiveFilters = !!selectedUniId || !!selectedFaculty;

  function clearFilters() {
    setSelectedUniId(null);
    setSelectedFaculty(null);
    setSearchQuery('');
  }

  const renderUser = ({ item }) => {
    const status = calculateAcademicStatus(item);
    const displayName = item.full_name || item.username || (item.email ? item.email.split('@')[0] : 'User');
    const firstLetter = displayName.charAt(0).toUpperCase();
    const isRequesting = requestingIds.includes(item.id);
    const compat = item._compat;

    let avatarColor = '#10b981';
    if (item.role === 'junior') avatarColor = '#3b82f6';
    else if (item.role === 'teacher') avatarColor = '#f59e0b';

    const uniShort = item.university?.short_name || item.university?.name || '';
    const deptOrFaculty = item.department || item.faculty || '';

    return (
      <View style={[styles.mentorCard, { backgroundColor: theme.card, borderColor: theme.border, borderWidth: darkMode ? 1 : 0 }]}>
        {item.avatar_url ? (
          <Image source={{ uri: item.avatar_url }} style={styles.avatarImg} />
        ) : (
          <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
            <Text style={styles.avatarText}>{firstLetter}</Text>
          </View>
        )}

        <View style={styles.infoContainer}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
            <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>{displayName}</Text>
            {item.is_super_admin && (
              <View style={styles.modTag}><Text style={styles.modTagText}>👑 Super Admin</Text></View>
            )}
            {!item.is_super_admin && item.is_admin && (
              <View style={styles.modTag}><Text style={styles.modTagText}>🛡️ Moderator</Text></View>
            )}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
            <View style={[styles.badgeInline, { backgroundColor: status.badgeBg }]}>
              <Text style={[styles.badgeInlineText, { color: status.badgeColor }]}>{status.badgeLabel}</Text>
            </View>
            <Text style={[styles.pointsText, { color: theme.subText }]}> ⭐ {item.points || 0} pts</Text>
          </View>

          {(uniShort || deptOrFaculty) ? (
            <Text style={[styles.metaText, { color: theme.subText }]} numberOfLines={1}>
              {uniShort ? `🏛️ ${uniShort}` : ''}{uniShort && deptOrFaculty ? ' • ' : ''}{deptOrFaculty ? `📚 ${deptOrFaculty}` : ''}
            </Text>
          ) : null}

          {smartMode && compat && (
            <View style={styles.compatRow}>
              <View style={styles.compatBadge}>
                <Text style={styles.compatBadgeText}>✨ {compat.percent}% match</Text>
              </View>
              {compat.reasons.length > 0 && (
                <Text style={[styles.compatReason, { color: theme.subText }]} numberOfLines={1}>
                  {compat.reasons[0]}
                </Text>
              )}
            </View>
          )}
        </View>

        <TouchableOpacity
          style={[styles.connectBtn, isRequesting && styles.connectBtnDisabled]}
          onPress={() => handleConnect(item.id)}
          disabled={isRequesting}
        >
          <Text style={styles.connectBtnText}>{isRequesting ? 'Sending...' : 'Connect'}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>{pageTitle}</Text>
        <View style={styles.headerRightSpace} />
      </View>

      <View style={[styles.searchContainer, { backgroundColor: theme.headerBg }]}>
        <TextInput
          style={[styles.searchInput, { backgroundColor: theme.inputBg, color: theme.text }]}
          placeholder="Search by name or username..."
          placeholderTextColor="#94a3b8"
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="none"
        />
      </View>

      {/* Smart Match Toggle */}
      <View style={[styles.smartRow, { backgroundColor: theme.headerBg }]}>
        <TouchableOpacity
          style={[styles.smartToggle, smartMode && styles.smartToggleActive]}
          onPress={() => setSmartMode(!smartMode)}
        >
          <Text style={[styles.smartToggleText, smartMode && { color: '#fff' }]}>
            ✨ Smart Match {smartMode ? 'ON' : 'OFF'}
          </Text>
        </TouchableOpacity>
        {smartMode && (
          <Text style={[styles.smartHint, { color: theme.subText }]}>
            Sorted by compatibility
          </Text>
        )}
      </View>

      <View style={[styles.filterBar, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.filterBtn, { backgroundColor: theme.inputBg }, selectedUniId && styles.filterBtnActive]}
          onPress={() => setUniModalVisible(true)}
        >
          <Text style={[styles.filterBtnText, { color: theme.subText }, selectedUniId && styles.filterBtnTextActive]} numberOfLines={1}>
            🏛️ {uniButtonLabel}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.filterBtn, { backgroundColor: theme.inputBg }, selectedFaculty && styles.filterBtnActive]}
          onPress={() => setFacultyModalVisible(true)}
        >
          <Text style={[styles.filterBtnText, { color: theme.subText }, selectedFaculty && styles.filterBtnTextActive]} numberOfLines={1}>
            📚 {facultyButtonLabel}
          </Text>
        </TouchableOpacity>

        {hasActiveFilters && (
          <TouchableOpacity style={styles.clearBtn} onPress={clearFilters}>
            <Text style={styles.clearBtnText}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={processedUsers}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderUser}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={[styles.emptyText, { color: theme.subText }]}>
                {smartMode
                  ? 'No smart matches yet. Add interests in your profile to improve matching.'
                  : hasActiveFilters || searchQuery
                  ? 'No users match your filters.'
                  : 'No users found yet.'}
              </Text>
              {smartMode && (
                <TouchableOpacity
                  style={styles.resetBtn}
                  onPress={() => { setSmartMode(false); clearFilters(); }}
                >
                  <Text style={styles.resetBtnText}>Show All Users</Text>
                </TouchableOpacity>
              )}
              {!smartMode && hasActiveFilters && (
                <TouchableOpacity style={styles.resetBtn} onPress={clearFilters}>
                  <Text style={styles.resetBtnText}>Reset Filters</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}

      {/* University Filter Modal */}
      <Modal visible={uniModalVisible} animationType="slide" onRequestClose={() => setUniModalVisible(false)}>
        <SafeAreaView style={[styles.modalContainer, { backgroundColor: theme.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Filter by University</Text>
            <TouchableOpacity onPress={() => setUniModalVisible(false)}>
              <Text style={styles.modalClose}>Close</Text>
            </TouchableOpacity>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">
            <TouchableOpacity
              style={[styles.modalItem, { borderBottomColor: theme.border }, !selectedUniId && styles.modalItemActive]}
              onPress={() => { setSelectedUniId(null); setUniModalVisible(false); }}
            >
              <Text style={[styles.modalItemText, { color: theme.text }, !selectedUniId && styles.modalItemTextActive]}>All Universities</Text>
            </TouchableOpacity>
            {universities.map((u) => (
              <TouchableOpacity
                key={u.id}
                style={[styles.modalItem, { borderBottomColor: theme.border }, selectedUniId === u.id && styles.modalItemActive]}
                onPress={() => { setSelectedUniId(u.id); setUniModalVisible(false); }}
              >
                <Text style={[styles.modalItemText, { color: theme.text }, selectedUniId === u.id && styles.modalItemTextActive]}>
                  {u.name}{u.short_name ? ` (${u.short_name})` : ''}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Faculty Filter Modal */}
      <Modal visible={facultyModalVisible} animationType="slide" onRequestClose={() => setFacultyModalVisible(false)}>
        <SafeAreaView style={[styles.modalContainer, { backgroundColor: theme.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Filter by Faculty</Text>
            <TouchableOpacity onPress={() => setFacultyModalVisible(false)}>
              <Text style={styles.modalClose}>Close</Text>
            </TouchableOpacity>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">
            <TouchableOpacity
              style={[styles.modalItem, { borderBottomColor: theme.border }, !selectedFaculty && styles.modalItemActive]}
              onPress={() => { setSelectedFaculty(null); setFacultyModalVisible(false); }}
            >
              <Text style={[styles.modalItemText, { color: theme.text }, !selectedFaculty && styles.modalItemTextActive]}>All Faculties</Text>
            </TouchableOpacity>
            {availableFaculties.map((fac) => (
              <TouchableOpacity
                key={fac}
                style={[styles.modalItem, { borderBottomColor: theme.border }, selectedFaculty === fac && styles.modalItemActive]}
                onPress={() => { setSelectedFaculty(fac); setFacultyModalVisible(false); }}
              >
                <Text style={[styles.modalItemText, { color: theme.text }, selectedFaculty === fac && styles.modalItemTextActive]}>{fac}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 15, borderBottomWidth: 1, paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  headerRightSpace: { width: 50 },

  searchContainer: { paddingHorizontal: 15, paddingTop: 12, paddingBottom: 6 },
  searchInput: { borderRadius: 10, paddingHorizontal: 15, paddingVertical: 10, fontSize: 15 },

  smartRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, paddingVertical: 6 },
  smartToggle: {
    paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20,
    backgroundColor: '#ede9fe', borderWidth: 1, borderColor: '#c4b5fd',
  },
  smartToggleActive: { backgroundColor: '#8b5cf6', borderColor: '#8b5cf6' },
  smartToggleText: { fontSize: 13, fontWeight: 'bold', color: '#6d28d9' },
  smartHint: { fontSize: 11, marginLeft: 10, fontStyle: 'italic' },

  filterBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, paddingBottom: 10, paddingTop: 6, borderBottomWidth: 1 },
  filterBtn: { flex: 1, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, marginRight: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  filterBtnActive: { backgroundColor: '#ede9fe', borderColor: '#8b5cf6' },
  filterBtnText: { fontSize: 13, fontWeight: '500' },
  filterBtnTextActive: { color: '#6d28d9', fontWeight: 'bold' },
  clearBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#fee2e2', justifyContent: 'center', alignItems: 'center' },
  clearBtnText: { color: '#ef4444', fontWeight: 'bold', fontSize: 16 },

  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 15 },
  mentorCard: {
    flexDirection: 'row', alignItems: 'center', padding: 15, borderRadius: 15, marginBottom: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 5, elevation: 2,
  },
  avatar: { width: 50, height: 50, borderRadius: 25, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  avatarImg: { width: 50, height: 50, borderRadius: 25, marginRight: 12, backgroundColor: '#e2e8f0' },
  avatarText: { color: '#ffffff', fontSize: 20, fontWeight: 'bold' },
  infoContainer: { flex: 1, marginRight: 8 },
  name: { fontSize: 15, fontWeight: 'bold', textTransform: 'capitalize' },
  modTag: { backgroundColor: '#e0f2fe', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, marginLeft: 6 },
  modTagText: { fontSize: 10, fontWeight: 'bold', color: '#0369a1' },
  badgeInline: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 10 },
  badgeInlineText: { fontSize: 11, fontWeight: 'bold' },
  pointsText: { fontSize: 11, fontWeight: 'bold', marginLeft: 4 },
  metaText: { fontSize: 11, marginTop: 4 },
  compatRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, flexWrap: 'wrap' },
  compatBadge: { backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  compatBadgeText: { fontSize: 11, fontWeight: 'bold', color: '#166534' },
  compatReason: { fontSize: 11, marginLeft: 6, fontStyle: 'italic' },
  connectBtn: { backgroundColor: '#eff6ff', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: '#bfdbfe' },
  connectBtnDisabled: { backgroundColor: '#e2e8f0', borderColor: '#cbd5e1' },
  connectBtnText: { color: '#2563eb', fontSize: 13, fontWeight: 'bold' },

  emptyState: { alignItems: 'center', marginTop: 50, paddingHorizontal: 20 },
  emptyText: { fontSize: 15, textAlign: 'center', lineHeight: 22 },
  resetBtn: { marginTop: 15, backgroundColor: '#e0e7ff', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 10 },
  resetBtnText: { color: '#4338ca', fontWeight: 'bold' },

  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15, borderBottomWidth: 1 },
  modalTitle: { fontSize: 18, fontWeight: 'bold' },
  modalClose: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  modalItem: { padding: 15, borderBottomWidth: 1 },
  modalItemActive: { backgroundColor: '#ede9fe' },
  modalItemText: { fontSize: 15 },
  modalItemTextActive: { color: '#6d28d9', fontWeight: 'bold' },
});