import React, { useState, useCallback, useMemo } from 'react';
import {
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity,
  TextInput, ActivityIndicator, Alert, Platform, RefreshControl, ScrollView, Animated
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { useSettings } from '../lib/SettingsContext';
import { usePressAnimation } from '../lib/AnimatedCard';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

/** Study Room card — extracted to safely host hooks for its buttons */
function RoomCard({ item, currentUserId, cancellingId, theme, onPress, onCancelRequest }) {
  const cardPress = usePressAnimation(0.98);
  const cancelPress = usePressAnimation(0.95);

  const isOwner = item.owner_id === currentUserId;
  const isMember = item.my_status === 'approved';
  const isPending = item.my_status === 'pending';
  const isFull = item.member_count >= item.max_members;
  const unread = item.unread_count || 0;

  let badgeText = null;
  let badgeStyle = null;
  if (isOwner) { badgeText = '👑 Owner'; badgeStyle = styles.badgeOwner; }
  else if (isMember) { badgeText = '✅ Member'; badgeStyle = styles.badgeMember; }
  else if (isPending) { badgeText = '⏳ Pending'; badgeStyle = styles.badgePending; }

  return (
    <Animated.View
      style={[
        styles.card,
        { backgroundColor: theme.card, borderColor: theme.border },
        { transform: [{ scale: cardPress.scale }] }
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onPress}
        onPressIn={cardPress.onPressIn}
        onPressOut={cardPress.onPressOut}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
              <Text style={[styles.roomName, { color: theme.text }]}>{item.name}</Text>
              {unread > 0 && isMember && (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadBadgeText}>{unread > 99 ? '99+' : unread}</Text>
                </View>
              )}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
              {item.course_code ? (
                <View style={styles.courseTag}><Text style={styles.courseTagText}>📘 {item.course_code}</Text></View>
              ) : null}
              {item.department ? (
                <View style={styles.deptTag}><Text style={styles.deptTagText}>📚 {item.department}</Text></View>
              ) : null}
              {item.university_name ? (
                <View style={styles.uniTag}><Text style={styles.uniTagText}>🏛️ {item.university_name}</Text></View>
              ) : (
                <View style={styles.globalTag}><Text style={styles.globalTagText}>🌍 Global</Text></View>
              )}
            </View>
          </View>
          {badgeText && (
            <View style={badgeStyle}><Text style={styles.badgeText}>{badgeText}</Text></View>
          )}
        </View>

        {item.description ? (
          <Text style={[styles.desc, { color: theme.subText }]} numberOfLines={2}>{item.description}</Text>
        ) : null}

        <View style={styles.footerRow}>
          <Text style={[styles.metaText, { color: theme.subText }]}>
            👤 {item.owner_name}  •  👥 {item.member_count}/{item.max_members}
          </Text>
          {isFull && !isOwner && !isMember && (
            <Text style={styles.fullTag}>FULL</Text>
          )}
        </View>
      </TouchableOpacity>

      {isPending && (
        <AnimatedTouchable
          style={[styles.cancelReqBtn, { transform: [{ scale: cancelPress.scale }] }]}
          onPress={onCancelRequest}
          onPressIn={cancelPress.onPressIn}
          onPressOut={cancelPress.onPressOut}
          activeOpacity={0.9}
          disabled={cancellingId === item.id}
        >
          {cancellingId === item.id ? (
            <ActivityIndicator size="small" color="#dc2626" />
          ) : (
            <Text style={styles.cancelReqBtnText}>✕ Cancel Request</Text>
          )}
        </AnimatedTouchable>
      )}
    </Animated.View>
  );
}

/** Department filter chip (used inside ScrollView horizontal) */
function DeptChip({ text, active, onPress }) {
  const { scale, onPressIn, onPressOut } = usePressAnimation(0.95);
  return (
    <AnimatedTouchable
      style={[styles.chip, active && styles.chipActive, { transform: [{ scale }] }]}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      activeOpacity={0.9}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{text}</Text>
    </AnimatedTouchable>
  );
}

export default function StudyRoomsScreen({ navigation }) {
  const { theme } = useSettings();
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [currentUserId, setCurrentUserId] = useState(null);
  const [activeTab, setActiveTab] = useState('mine');
  const [selectedDept, setSelectedDept] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);

  // press scales
  const backPress = usePressAnimation(0.92);
  const createPress = usePressAnimation(0.93);
  const mineTabPress = usePressAnimation(0.96);
  const globalTabPress = usePressAnimation(0.96);
  const explorePress = usePressAnimation(0.94);
  const clearFiltersPress = usePressAnimation(0.94);

  useFocusEffect(useCallback(() => { loadRooms(); }, []));

  async function loadRooms() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setCurrentUserId(user.id);

      const { data, error } = await supabase.rpc('list_study_rooms', { p_search: null });
      if (error) throw error;
      setRooms(data || []);
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  function onRefresh() {
    setRefreshing(true);
    loadRooms();
  }

  const myRooms = useMemo(
    () => rooms.filter(r => r.my_status === 'approved' || r.my_status === 'pending'),
    [rooms]
  );

  const globalRooms = useMemo(
    () => rooms.filter(r => r.my_status !== 'approved'),
    [rooms]
  );

  // Global ট্যাবের জন্য unique departments
  const globalDepartments = useMemo(() => {
    const depts = globalRooms
      .map(r => (r.department || '').trim())
      .filter(Boolean);
    return [...new Set(depts)].sort();
  }, [globalRooms]);

  const displayedRooms = useMemo(() => {
    const source = activeTab === 'mine' ? myRooms : globalRooms;
    const q = search.trim().toLowerCase();

    return source.filter(r => {
      const matchSearch = !q ||
        (r.name || '').toLowerCase().includes(q) ||
        (r.course_code || '').toLowerCase().includes(q) ||
        (r.department || '').toLowerCase().includes(q) ||
        (r.university_name || '').toLowerCase().includes(q);
      const matchDept = activeTab !== 'global' || !selectedDept || (r.department || '').trim() === selectedDept;
      return matchSearch && matchDept;
    });
  }, [activeTab, myRooms, globalRooms, search, selectedDept]);

  async function handleCancelRequest(room) {
    Alert.alert(
      'Cancel Request',
      `Cancel your join request for "${room.name}"?`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Cancel Request',
          style: 'destructive',
          onPress: async () => {
            setCancellingId(room.id);
            try {
              const { error } = await supabase.rpc('cancel_study_room_request', { p_room_id: room.id });
              if (error) throw error;
              loadRooms();
            } catch (e) {
              Alert.alert('Error', e.message);
            } finally {
              setCancellingId(null);
            }
          }
        }
      ]
    );
  }

  const renderRoom = ({ item }) => (
    <RoomCard
      item={item}
      currentUserId={currentUserId}
      cancellingId={cancellingId}
      theme={theme}
      onPress={() => navigation.navigate('StudyRoomChat', { roomId: item.id, roomName: item.name })}
      onCancelRequest={() => handleCancelRequest(item)}
    />
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <AnimatedTouchable
          onPress={() => navigation.goBack()}
          onPressIn={backPress.onPressIn}
          onPressOut={backPress.onPressOut}
          style={[styles.backBtn, { transform: [{ scale: backPress.scale }] }]}
          activeOpacity={0.9}
        >
          <Text style={styles.backBtnText}>← Back</Text>
        </AnimatedTouchable>
        <Text style={[styles.headerTitle, { color: theme.text }]}>📚 Study Rooms</Text>
        <AnimatedTouchable
          onPress={() => navigation.navigate('CreateStudyRoom')}
          onPressIn={createPress.onPressIn}
          onPressOut={createPress.onPressOut}
          style={{ transform: [{ scale: createPress.scale }] }}
          activeOpacity={0.9}
        >
          <Text style={styles.addBtnText}>+ Create</Text>
        </AnimatedTouchable>
      </View>

      {/* Tabs */}
      <View style={[styles.tabRow, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <AnimatedTouchable
          style={[styles.tabBtn, activeTab === 'mine' && styles.tabBtnActive, { transform: [{ scale: mineTabPress.scale }] }]}
          onPress={() => { setActiveTab('mine'); setSelectedDept(null); }}
          onPressIn={mineTabPress.onPressIn}
          onPressOut={mineTabPress.onPressOut}
          activeOpacity={0.9}
        >
          <Text style={[styles.tabText, activeTab === 'mine' && styles.tabTextActive]}>
            🎓 My Rooms ({myRooms.length})
          </Text>
        </AnimatedTouchable>
        <AnimatedTouchable
          style={[styles.tabBtn, activeTab === 'global' && styles.tabBtnActive, { transform: [{ scale: globalTabPress.scale }] }]}
          onPress={() => setActiveTab('global')}
          onPressIn={globalTabPress.onPressIn}
          onPressOut={globalTabPress.onPressOut}
          activeOpacity={0.9}
        >
          <Text style={[styles.tabText, activeTab === 'global' && styles.tabTextActive]}>
            🌍 Global ({globalRooms.length})
          </Text>
        </AnimatedTouchable>
      </View>

      <View style={[styles.searchBox, { backgroundColor: theme.headerBg }]}>
        <TextInput
          style={[styles.searchInput, { backgroundColor: theme.inputBg, color: theme.text }]}
          placeholder={activeTab === 'mine' ? 'Search my rooms...' : 'Search by name, course or university...'}
          placeholderTextColor="#94a3b8"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
      </View>

      {/* Department Filter Chips (শুধু Global ট্যাবে) */}
      {activeTab === 'global' && globalDepartments.length > 0 && (
        <View style={[styles.chipsWrapper, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 15, paddingVertical: 8 }}>
            <DeptChip
              text="All Departments"
              active={!selectedDept}
              onPress={() => setSelectedDept(null)}
            />
            {globalDepartments.map((dept) => (
              <DeptChip
                key={dept}
                text={`📚 ${dept}`}
                active={selectedDept === dept}
                onPress={() => setSelectedDept(dept)}
              />
            ))}
          </ScrollView>
        </View>
      )}

      {loading && rooms.length === 0 ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={displayedRooms}
          keyExtractor={(item) => item.id}
          renderItem={renderRoom}
          contentContainerStyle={{ padding: 15 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 60, paddingHorizontal: 25 }}>
              <Text style={{ fontSize: 40 }}>
                {activeTab === 'mine' ? '👥' : '🌍'}
              </Text>
              <Text style={[styles.emptyText, { color: theme.subText }]}>
                {search || (activeTab === 'global' && selectedDept)
                  ? 'No rooms match your filters.'
                  : activeTab === 'mine'
                  ? "You haven't joined any study rooms yet.\nExplore Global Rooms to find one!"
                  : 'No rooms available to join yet.\nCreate the first one!'}
              </Text>
              {activeTab === 'mine' && !search && (
                <AnimatedTouchable
                  style={[styles.exploreBtn, { transform: [{ scale: explorePress.scale }] }]}
                  onPress={() => setActiveTab('global')}
                  onPressIn={explorePress.onPressIn}
                  onPressOut={explorePress.onPressOut}
                  activeOpacity={0.9}
                >
                  <Text style={styles.exploreBtnText}>Explore Global Rooms →</Text>
                </AnimatedTouchable>
              )}
              {activeTab === 'global' && (search || selectedDept) && (
                <AnimatedTouchable
                  style={[styles.exploreBtn, { transform: [{ scale: clearFiltersPress.scale }] }]}
                  onPress={() => { setSearch(''); setSelectedDept(null); }}
                  onPressIn={clearFiltersPress.onPressIn}
                  onPressOut={clearFiltersPress.onPressOut}
                  activeOpacity={0.9}
                >
                  <Text style={styles.exploreBtnText}>Clear Filters</Text>
                </AnimatedTouchable>
              )}
            </View>
          }
        />
      )}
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
  addBtnText: { color: '#8b5cf6', fontWeight: 'bold', fontSize: 14 },

  tabRow: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1 },
  tabBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10, marginHorizontal: 4, backgroundColor: '#f1f5f9' },
  tabBtnActive: { backgroundColor: '#ede9fe' },
  tabText: { fontSize: 13, fontWeight: 'bold', color: '#64748b' },
  tabTextActive: { color: '#6d28d9', fontWeight: 'bold' },

  searchBox: { paddingHorizontal: 15, paddingVertical: 10 },
  searchInput: { borderRadius: 10, paddingHorizontal: 15, paddingVertical: 10, fontSize: 14 },

  chipsWrapper: { borderBottomWidth: 1 },
  chip: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16,
    backgroundColor: '#f1f5f9', marginRight: 8, borderWidth: 1, borderColor: '#e2e8f0',
  },
  chipActive: { backgroundColor: '#8b5cf6', borderColor: '#8b5cf6' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  chipTextActive: { color: '#fff', fontWeight: 'bold' },

  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: { padding: 15, borderRadius: 14, borderWidth: 1, marginBottom: 12 },
  roomName: { fontSize: 16, fontWeight: 'bold' },
  unreadBadge: {
    backgroundColor: '#dc2626', paddingHorizontal: 7, paddingVertical: 2,
    borderRadius: 10, marginLeft: 8, minWidth: 22, alignItems: 'center',
  },
  unreadBadgeText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },

  courseTag: { backgroundColor: '#ede9fe', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, marginRight: 6, marginTop: 4 },
  courseTagText: { fontSize: 11, fontWeight: 'bold', color: '#6d28d9' },
  deptTag: { backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, marginRight: 6, marginTop: 4 },
  deptTagText: { fontSize: 11, fontWeight: 'bold', color: '#166534' },
  uniTag: { backgroundColor: '#e0f2fe', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, marginRight: 6, marginTop: 4 },
  uniTagText: { fontSize: 11, fontWeight: 'bold', color: '#0369a1' },
  globalTag: { backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, marginRight: 6, marginTop: 4 },
  globalTagText: { fontSize: 11, fontWeight: 'bold', color: '#166534' },

  badgeOwner: { backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, marginLeft: 8 },
  badgeMember: { backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, marginLeft: 8 },
  badgePending: { backgroundColor: '#fee2e2', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, marginLeft: 8 },
  badgeText: { fontSize: 11, fontWeight: 'bold', color: '#1e293b' },

  desc: { fontSize: 13, marginTop: 8, lineHeight: 19 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  metaText: { fontSize: 12 },
  fullTag: { fontSize: 10, fontWeight: 'bold', color: '#dc2626' },

  cancelReqBtn: {
    marginTop: 10, paddingVertical: 8, borderRadius: 8,
    backgroundColor: '#fee2e2', alignItems: 'center',
  },
  cancelReqBtnText: { color: '#dc2626', fontWeight: 'bold', fontSize: 13 },

  emptyText: { textAlign: 'center', marginTop: 10, fontSize: 14, lineHeight: 21 },
  exploreBtn: { marginTop: 18, backgroundColor: '#8b5cf6', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 10 },
  exploreBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
});