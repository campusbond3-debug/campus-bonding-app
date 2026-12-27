import React, { useState, useCallback } from 'react';
import {
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity,
  TextInput, ActivityIndicator, Alert, Platform, RefreshControl, Image
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { useSettings } from '../lib/SettingsContext';

export default function StudyRoomsScreen({ navigation }) {
  const { theme } = useSettings();
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [currentUserId, setCurrentUserId] = useState(null);

  useFocusEffect(useCallback(() => { loadRooms(); }, []));

  async function loadRooms() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setCurrentUserId(user.id);

      const { data, error } = await supabase.rpc('list_study_rooms', { p_search: search || null });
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

  const renderRoom = ({ item }) => {
    const isOwner = item.owner_id === currentUserId;
    const isMember = item.my_status === 'approved';
    const isPending = item.my_status === 'pending';
    const isFull = item.member_count >= item.max_members;

    let badgeText = null;
    let badgeStyle = null;
    if (isOwner) { badgeText = '👑 Owner'; badgeStyle = styles.badgeOwner; }
    else if (isMember) { badgeText = '✅ Member'; badgeStyle = styles.badgeMember; }
    else if (isPending) { badgeText = '⏳ Pending'; badgeStyle = styles.badgePending; }

    return (
      <TouchableOpacity
        style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
        onPress={() => navigation.navigate('StudyRoomChat', { roomId: item.id, roomName: item.name })}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.roomName, { color: theme.text }]}>{item.name}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
              {item.course_code ? (
                <View style={styles.courseTag}>
                  <Text style={styles.courseTagText}>📘 {item.course_code}</Text>
                </View>
              ) : null}
              {item.department ? (
                <View style={styles.deptTag}>
                  <Text style={styles.deptTagText}>📚 {item.department}</Text>
                </View>
              ) : null}
              {item.university_name ? (
                <View style={styles.uniTag}>
                  <Text style={styles.uniTagText}>🏛️ {item.university_name}</Text>
                </View>
              ) : null}
            </View>
          </View>
          {badgeText && (
            <View style={badgeStyle}>
              <Text style={styles.badgeText}>{badgeText}</Text>
            </View>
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
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>📚 Study Rooms</Text>
        <TouchableOpacity onPress={() => navigation.navigate('CreateStudyRoom')}>
          <Text style={styles.addBtnText}>+ Create</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.searchBox, { backgroundColor: theme.headerBg }]}>
        <TextInput
          style={[styles.searchInput, { backgroundColor: theme.inputBg, color: theme.text }]}
          placeholder="Search by name, course or department..."
          placeholderTextColor="#94a3b8"
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={loadRooms}
          returnKeyType="search"
        />
      </View>

      {loading && rooms.length === 0 ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={rooms}
          keyExtractor={(item) => item.id}
          renderItem={renderRoom}
          contentContainerStyle={{ padding: 15 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 60 }}>
              <Text style={{ fontSize: 40 }}>📭</Text>
              <Text style={[styles.emptyText, { color: theme.subText }]}>
                No study rooms yet. Create the first one!
              </Text>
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

  searchBox: { paddingHorizontal: 15, paddingVertical: 10 },
  searchInput: { borderRadius: 10, paddingHorizontal: 15, paddingVertical: 10, fontSize: 14 },

  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: { padding: 15, borderRadius: 14, borderWidth: 1, marginBottom: 12 },
  roomName: { fontSize: 16, fontWeight: 'bold' },
  courseTag: { backgroundColor: '#ede9fe', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, marginRight: 6, marginTop: 4 },
  courseTagText: { fontSize: 11, fontWeight: 'bold', color: '#6d28d9' },
  deptTag: { backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, marginRight: 6, marginTop: 4 },
  deptTagText: { fontSize: 11, fontWeight: 'bold', color: '#166534' },
  uniTag: { backgroundColor: '#e0f2fe', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, marginRight: 6, marginTop: 4 },
  uniTagText: { fontSize: 11, fontWeight: 'bold', color: '#0369a1' },
  badgeOwner: { backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, marginLeft: 8 },
  badgeMember: { backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, marginLeft: 8 },
  badgePending: { backgroundColor: '#fee2e2', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, marginLeft: 8 },
  badgeText: { fontSize: 11, fontWeight: 'bold', color: '#1e293b' },
  desc: { fontSize: 13, marginTop: 8, lineHeight: 19 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  metaText: { fontSize: 12 },
  fullTag: { fontSize: 10, fontWeight: 'bold', color: '#dc2626' },
  emptyText: { textAlign: 'center', marginTop: 10, fontSize: 14 },
});