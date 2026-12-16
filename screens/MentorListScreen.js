import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  Alert, ActivityIndicator, TextInput, Modal, Platform, ScrollView 
} from 'react-native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus, getEffectiveRole } from '../lib/academicStatus';

export default function MentorListScreen({ navigation }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageTitle, setPageTitle] = useState('Find People');
  const [currentUserId, setCurrentUserId] = useState(null);
  const [requestingIds, setRequestingIds] = useState([]);

  // সার্চ ও ফিল্টার স্টেট
  const [searchQuery, setSearchQuery] = useState('');
  const [universities, setUniversities] = useState([]);
  const [selectedUniId, setSelectedUniId] = useState(null); // null = All
  const [selectedFaculty, setSelectedFaculty] = useState(null); // null = All
  const [uniModalVisible, setUniModalVisible] = useState(false);
  const [facultyModalVisible, setFacultyModalVisible] = useState(false);

  useEffect(() => {
    fetchUniversities();
    fetchTargetUsers();
  }, []);

  async function fetchUniversities() {
    try {
      const { data } = await supabase
        .from('universities')
        .select('id, name, short_name')
        .order('name');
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

      // বর্তমান ইউজারের প্রোফাইল থেকে effectiveRole বের করা
      const { data: myProfile } = await supabase
        .from('profiles')
        .select('role, account_type, academic_badge')
        .eq('id', user.id)
        .single();

      const myEffectiveRole = getEffectiveRole(
        myProfile?.role,
        myProfile?.account_type,
        myProfile?.academic_badge
      );

      // কোন রোলগুলো দেখানো হবে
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

      // ইউজারদের সাথে তাদের বিশ্ববিদ্যালয়ের তথ্যও নিয়ে আসা
      const { data, error } = await supabase
        .from('profiles')
        .select(`
          *,
          university:university_id (id, name, short_name, type)
        `)
        .in('role', targetRoles)
        .neq('id', user.id)
        .eq('is_approved', true)
        .eq('is_suspended', false);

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
        } else {
          throw error;
        }
      } else {
        Alert.alert('Success', 'Connection request sent successfully!');
      }
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setRequestingIds((prev) => prev.filter((id) => id !== receiverId));
    }
  }

  // ইউজার লিস্ট থেকে ডাইনামিক ফ্যাকাল্টি অপশন তৈরি
  const availableFaculties = [...new Set(users.map((u) => u.faculty).filter(Boolean))].sort();

  // ফিল্টার ও সার্চ প্রয়োগ
  const filteredUsers = users.filter((u) => {
    const q = searchQuery.trim().toLowerCase();
    const displayName = (u.full_name || u.username || u.email || '').toLowerCase();

    const matchSearch = !q || displayName.includes(q);
    const matchUni = !selectedUniId || u.university_id === selectedUniId;
    const matchFaculty = !selectedFaculty || u.faculty === selectedFaculty;

    return matchSearch && matchUni && matchFaculty;
  });

  const selectedUniObj = universities.find((u) => u.id === selectedUniId);
  const uniButtonLabel = selectedUniObj
    ? selectedUniObj.short_name || selectedUniObj.name
    : 'All Universities';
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

    // রোল অনুযায়ী অ্যাভাটার রঙ
    let avatarColor = '#10b981';
    if (item.role === 'junior') avatarColor = '#3b82f6';
    else if (item.role === 'teacher') avatarColor = '#f59e0b';

    const uniShort = item.university?.short_name || item.university?.name || '';
    const deptOrFaculty = item.department || item.faculty || '';

    return (
      <View style={styles.mentorCard}>
        <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
          <Text style={styles.avatarText}>{firstLetter}</Text>
        </View>

        <View style={styles.infoContainer}>
          <Text style={styles.name} numberOfLines={1}>{displayName}</Text>
          <View style={[styles.badgeInline, { backgroundColor: status.badgeBg }]}>
            <Text style={[styles.badgeInlineText, { color: status.badgeColor }]}>
              {status.badgeLabel}
            </Text>
          </View>
          {(uniShort || deptOrFaculty) ? (
            <Text style={styles.metaText} numberOfLines={1}>
              {uniShort ? `🏛️ ${uniShort}` : ''}{uniShort && deptOrFaculty ? ' • ' : ''}{deptOrFaculty ? `📚 ${deptOrFaculty}` : ''}
            </Text>
          ) : null}
        </View>

        <TouchableOpacity
          style={[styles.connectBtn, isRequesting && styles.connectBtnDisabled]}
          onPress={() => handleConnect(item.id)}
          disabled={isRequesting}
        >
          <Text style={styles.connectBtnText}>
            {isRequesting ? 'Sending...' : 'Connect'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{pageTitle}</Text>
        <View style={styles.headerRightSpace} />
      </View>

      {/* সার্চ বার */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name or username..."
          placeholderTextColor="#94a3b8"
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="none"
        />
      </View>

      {/* ফিল্টার বার */}
      <View style={styles.filterBar}>
        <TouchableOpacity
          style={[styles.filterBtn, selectedUniId && styles.filterBtnActive]}
          onPress={() => setUniModalVisible(true)}
        >
          <Text style={[styles.filterBtnText, selectedUniId && styles.filterBtnTextActive]} numberOfLines={1}>
            🏛️ {uniButtonLabel}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.filterBtn, selectedFaculty && styles.filterBtnActive]}
          onPress={() => setFacultyModalVisible(true)}
        >
          <Text style={[styles.filterBtnText, selectedFaculty && styles.filterBtnTextActive]} numberOfLines={1}>
            📚 {facultyButtonLabel}
          </Text>
        </TouchableOpacity>

        {hasActiveFilters && (
          <TouchableOpacity style={styles.clearBtn} onPress={clearFilters}>
            <Text style={styles.clearBtnText}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* মেইন লিস্ট */}
      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color="#8b5cf6" />
        </View>
      ) : (
        <FlatList
          data={filteredUsers}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderUser}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>
                {hasActiveFilters || searchQuery
                  ? 'No users match your filters.'
                  : 'No users found yet.'}
              </Text>
              {hasActiveFilters && (
                <TouchableOpacity style={styles.resetBtn} onPress={clearFilters}>
                  <Text style={styles.resetBtnText}>Reset Filters</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}

      {/* University Filter Modal */}
      <Modal
        visible={uniModalVisible}
        animationType="slide"
        onRequestClose={() => setUniModalVisible(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Filter by University</Text>
            <TouchableOpacity onPress={() => setUniModalVisible(false)}>
              <Text style={styles.modalClose}>Close</Text>
            </TouchableOpacity>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">
            <TouchableOpacity
              style={[styles.modalItem, !selectedUniId && styles.modalItemActive]}
              onPress={() => {
                setSelectedUniId(null);
                setUniModalVisible(false);
              }}
            >
              <Text style={[styles.modalItemText, !selectedUniId && styles.modalItemTextActive]}>
                All Universities
              </Text>
            </TouchableOpacity>
            {universities.map((u) => (
              <TouchableOpacity
                key={u.id}
                style={[styles.modalItem, selectedUniId === u.id && styles.modalItemActive]}
                onPress={() => {
                  setSelectedUniId(u.id);
                  setUniModalVisible(false);
                }}
              >
                <Text style={[styles.modalItemText, selectedUniId === u.id && styles.modalItemTextActive]}>
                  {u.name}{u.short_name ? ` (${u.short_name})` : ''}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Faculty Filter Modal */}
      <Modal
        visible={facultyModalVisible}
        animationType="slide"
        onRequestClose={() => setFacultyModalVisible(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Filter by Faculty</Text>
            <TouchableOpacity onPress={() => setFacultyModalVisible(false)}>
              <Text style={styles.modalClose}>Close</Text>
            </TouchableOpacity>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">
            <TouchableOpacity
              style={[styles.modalItem, !selectedFaculty && styles.modalItemActive]}
              onPress={() => {
                setSelectedFaculty(null);
                setFacultyModalVisible(false);
              }}
            >
              <Text style={[styles.modalItemText, !selectedFaculty && styles.modalItemTextActive]}>
                All Faculties
              </Text>
            </TouchableOpacity>
            {availableFaculties.length === 0 ? (
              <Text style={styles.noFacultiesText}>No faculties available from current list.</Text>
            ) : (
              availableFaculties.map((fac) => (
                <TouchableOpacity
                  key={fac}
                  style={[styles.modalItem, selectedFaculty === fac && styles.modalItemActive]}
                  onPress={() => {
                    setSelectedFaculty(fac);
                    setFacultyModalVisible(false);
                  }}
                >
                  <Text style={[styles.modalItemText, selectedFaculty === fac && styles.modalItemTextActive]}>
                    {fac}
                  </Text>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  headerRightSpace: { width: 50 },

  searchContainer: { paddingHorizontal: 15, paddingTop: 12, paddingBottom: 6, backgroundColor: '#ffffff' },
  searchInput: {
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 10,
    fontSize: 15,
    color: '#1e293b',
  },

  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingBottom: 10,
    paddingTop: 6,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  filterBtn: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  filterBtnActive: { backgroundColor: '#ede9fe', borderColor: '#8b5cf6' },
  filterBtnText: { color: '#475569', fontSize: 13, fontWeight: '500' },
  filterBtnTextActive: { color: '#6d28d9', fontWeight: 'bold' },
  clearBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#fee2e2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearBtnText: { color: '#ef4444', fontWeight: 'bold', fontSize: 16 },

  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 15 },
  mentorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 15,
    borderRadius: 15,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarText: { color: '#ffffff', fontSize: 20, fontWeight: 'bold' },
  infoContainer: { flex: 1, marginRight: 8 },
  name: { fontSize: 15, fontWeight: 'bold', color: '#1e293b', textTransform: 'capitalize' },
  badgeInline: {
    alignSelf: 'flex-start',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 10,
    marginTop: 4,
  },
  badgeInlineText: { fontSize: 11, fontWeight: 'bold' },
  metaText: { fontSize: 11, color: '#64748b', marginTop: 4 },
  connectBtn: {
    backgroundColor: '#eff6ff',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  connectBtnDisabled: { backgroundColor: '#e2e8f0', borderColor: '#cbd5e1' },
  connectBtnText: { color: '#2563eb', fontSize: 13, fontWeight: 'bold' },

  emptyState: { alignItems: 'center', marginTop: 50, paddingHorizontal: 20 },
  emptyText: { fontSize: 15, color: '#64748b', textAlign: 'center' },
  resetBtn: {
    marginTop: 15,
    backgroundColor: '#e0e7ff',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
  },
  resetBtnText: { color: '#4338ca', fontWeight: 'bold' },

  modalContainer: { flex: 1, backgroundColor: '#ffffff' },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  modalClose: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  modalItem: { padding: 15, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  modalItemActive: { backgroundColor: '#ede9fe' },
  modalItemText: { fontSize: 15, color: '#1e293b' },
  modalItemTextActive: { color: '#6d28d9', fontWeight: 'bold' },
  noFacultiesText: { textAlign: 'center', color: '#94a3b8', marginTop: 30, padding: 20 },
});