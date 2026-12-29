import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, Modal, Animated 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';
import { usePressAnimation } from '../lib/AnimatedCard';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

/** Event card — extract to safely host hooks for its 4 buttons */
function EventCard({ item, currentUserId, myStatus, counts, onToggleRsvp, onShowAttendees, onDelete }) {
  const rsvpGoingPress = usePressAnimation(0.95);
  const rsvpInterestedPress = usePressAnimation(0.95);
  const attendeesPress = usePressAnimation(0.95);
  const deletePress = usePressAnimation(0.85);

  const creator = item.creator || {};
  const status = calculateAcademicStatus(creator);
  const creatorName = creator.full_name || creator.username || 'Admin';
  const isMyEvent = item.creator_id === currentUserId;
  const targetUniName = item.target_university?.short_name || item.target_university?.name || '';

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.dateBadge}>
          <Text style={styles.dateText}>{item.event_date}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {item.target_faculty ? (
            <View style={styles.facultyTag}>
              <Text style={styles.facultyTagText}>📚 {item.target_faculty}</Text>
            </View>
          ) : (
            <View style={styles.facultyTag}>
              <Text style={styles.facultyTagText}>🏛️ All Faculties</Text>
            </View>
          )}
          {isMyEvent && (
            <AnimatedTouchable
              onPress={onDelete}
              onPressIn={deletePress.onPressIn}
              onPressOut={deletePress.onPressOut}
              style={{ transform: [{ scale: deletePress.scale }] }}
              activeOpacity={0.85}
            >
              <Text style={{ fontSize: 18, marginLeft: 8 }}>🗑️</Text>
            </AnimatedTouchable>
          )}
        </View>
      </View>

      <Text style={styles.title}>{item.title}</Text>

      <View style={styles.infoRow}>
        <Text style={styles.infoText}>⏰ {item.event_time || 'All Day'}</Text>
        <Text style={styles.infoText}>📍 {item.location || 'TBA'}</Text>
        {targetUniName ? <Text style={styles.infoText}>🏛️ {targetUniName}</Text> : null}
      </View>

      {item.description ? (
        <Text style={styles.description} numberOfLines={3}>{item.description}</Text>
      ) : null}

      <View style={styles.creatorRow}>
        <Text style={styles.creatorText}>Posted by: {creatorName}</Text>
        <View style={[styles.badgeInline, { backgroundColor: status.badgeBg }]}>
          <Text style={[styles.badgeInlineText, { color: status.badgeColor }]}>
            {status.badgeLabel}
          </Text>
        </View>
      </View>

      <View style={styles.rsvpSection}>
        <AnimatedTouchable
          style={[
            styles.rsvpBtn,
            myStatus === 'going' && styles.rsvpBtnGoingActive,
            { transform: [{ scale: rsvpGoingPress.scale }] }
          ]}
          onPress={() => onToggleRsvp('going')}
          onPressIn={rsvpGoingPress.onPressIn}
          onPressOut={rsvpGoingPress.onPressOut}
          activeOpacity={0.9}
        >
          <Text style={[
            styles.rsvpBtnText,
            myStatus === 'going' && styles.rsvpBtnTextActive
          ]}>
            ✅ Going ({counts.going})
          </Text>
        </AnimatedTouchable>

        <AnimatedTouchable
          style={[
            styles.rsvpBtn,
            myStatus === 'interested' && styles.rsvpBtnInterestedActive,
            { transform: [{ scale: rsvpInterestedPress.scale }] }
          ]}
          onPress={() => onToggleRsvp('interested')}
          onPressIn={rsvpInterestedPress.onPressIn}
          onPressOut={rsvpInterestedPress.onPressOut}
          activeOpacity={0.9}
        >
          <Text style={[
            styles.rsvpBtnText,
            myStatus === 'interested' && styles.rsvpBtnTextActive
          ]}>
            👍 Interested ({counts.interested})
          </Text>
        </AnimatedTouchable>
      </View>

      {(counts.going + counts.interested) > 0 && (
        <AnimatedTouchable
          style={[styles.viewAttendeesBtn, { transform: [{ scale: attendeesPress.scale }] }]}
          onPress={onShowAttendees}
          onPressIn={attendeesPress.onPressIn}
          onPressOut={attendeesPress.onPressOut}
          activeOpacity={0.9}
        >
          <Text style={styles.viewAttendeesText}>
            👥 View Attendees ({counts.going + counts.interested})
          </Text>
        </AnimatedTouchable>
      )}
    </View>
  );
}

export default function EventsScreen({ navigation }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [isModerator, setIsModerator] = useState(false);
  const [myRsvps, setMyRsvps] = useState({});
  const [rsvpCounts, setRsvpCounts] = useState({});

  // Attendee Modal
  const [attendeeModalVisible, setAttendeeModalVisible] = useState(false);
  const [attendees, setAttendees] = useState([]);
  const [attendeesLoading, setAttendeesLoading] = useState(false);
  const [attendeeEventTitle, setAttendeeEventTitle] = useState('');

  // press scales
  const backPress = usePressAnimation(0.92);
  const addPress = usePressAnimation(0.93);
  const modalBackPress = usePressAnimation(0.92);

  useFocusEffect(
    React.useCallback(() => {
      fetchAll();
    }, [])
  );

  async function fetchAll() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);

      const { data: myProfile } = await supabase
        .from('profiles')
        .select('is_admin, is_super_admin')
        .eq('id', user.id)
        .single();

      setIsModerator(!!(myProfile?.is_admin || myProfile?.is_super_admin));

      // Events (RLS automatically filters by user's uni/faculty)
      const { data: eventsData, error } = await supabase
        .from('events')
        .select(`
          *,
          creator:creator_id (
            email, role, full_name, username, account_type, academic_badge,
            admission_year, degree_duration_years, semester_duration_months,
            university:university_id (name, short_name)
          ),
          target_university:target_university_id (name, short_name)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setEvents(eventsData || []);

      // RSVPs
      if (eventsData && eventsData.length > 0) {
        const eventIds = eventsData.map(e => e.id);
        const { data: rsvpsData } = await supabase
          .from('event_rsvp')
          .select('event_id, user_id, status')
          .in('event_id', eventIds);

        const counts = {};
        const mine = {};
        (rsvpsData || []).forEach(r => {
          counts[r.event_id] = counts[r.event_id] || { going: 0, interested: 0 };
          counts[r.event_id][r.status]++;
          if (r.user_id === user.id) mine[r.event_id] = r.status;
        });
        setRsvpCounts(counts);
        setMyRsvps(mine);
      } else {
        setRsvpCounts({});
        setMyRsvps({});
      }
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function toggleRsvp(eventId, newStatus) {
    const currentStatus = myRsvps[eventId];
    try {
      if (currentStatus === newStatus) {
        // Remove
        const { error } = await supabase
          .from('event_rsvp')
          .delete()
          .eq('event_id', eventId)
          .eq('user_id', currentUserId);
        if (error) throw error;

        const newMine = { ...myRsvps };
        delete newMine[eventId];
        setMyRsvps(newMine);

        const newCounts = { ...rsvpCounts };
        if (newCounts[eventId]) {
          newCounts[eventId] = { ...newCounts[eventId] };
          newCounts[eventId][newStatus]--;
        }
        setRsvpCounts(newCounts);
      } else if (currentStatus) {
        // Update
        const { error } = await supabase
          .from('event_rsvp')
          .update({ status: newStatus })
          .eq('event_id', eventId)
          .eq('user_id', currentUserId);
        if (error) throw error;

        setMyRsvps({ ...myRsvps, [eventId]: newStatus });

        const newCounts = { ...rsvpCounts };
        newCounts[eventId] = { ...newCounts[eventId] };
        newCounts[eventId][currentStatus]--;
        newCounts[eventId][newStatus]++;
        setRsvpCounts(newCounts);
      } else {
        // Insert
        const { error } = await supabase
          .from('event_rsvp')
          .insert({ event_id: eventId, user_id: currentUserId, status: newStatus });
        if (error) throw error;

        setMyRsvps({ ...myRsvps, [eventId]: newStatus });

        const newCounts = { ...rsvpCounts };
        newCounts[eventId] = newCounts[eventId] || { going: 0, interested: 0 };
        newCounts[eventId] = { ...newCounts[eventId] };
        newCounts[eventId][newStatus]++;
        setRsvpCounts(newCounts);
      }
    } catch (error) {
      Alert.alert('RSVP Error', error.message);
    }
  }

  async function showAttendees(event) {
    setAttendeeEventTitle(event.title);
    setAttendeeModalVisible(true);
    setAttendeesLoading(true);
    setAttendees([]);
    try {
      const { data, error } = await supabase
        .from('event_rsvp')
        .select(`
          status,
          user:user_id (
            full_name, username, faculty, department, account_type, academic_badge,
            admission_year, degree_duration_years, semester_duration_months,
            university:university_id (name, short_name)
          )
        `)
        .eq('event_id', event.id)
        .order('created_at', { ascending: true });

      if (error) throw error;
      setAttendees(data || []);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setAttendeesLoading(false);
    }
  }

  async function handleDelete(eventId) {
    Alert.alert("Delete Event", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const { error } = await supabase.from('events').delete().eq('id', eventId);
          if (!error) setEvents(prev => prev.filter(e => e.id !== eventId));
        }
      }
    ]);
  }

  const renderEvent = ({ item }) => (
    <EventCard
      item={item}
      currentUserId={currentUserId}
      myStatus={myRsvps[item.id]}
      counts={rsvpCounts[item.id] || { going: 0, interested: 0 }}
      onToggleRsvp={(status) => toggleRsvp(item.id, status)}
      onShowAttendees={() => showAttendees(item)}
      onDelete={() => handleDelete(item.id)}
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
        <Text style={styles.headerTitle}>Campus Events</Text>
        {isModerator ? (
          <AnimatedTouchable
            onPress={() => navigation.navigate('CreateEvent')}
            onPressIn={addPress.onPressIn}
            onPressOut={addPress.onPressOut}
            style={[styles.addBtn, { transform: [{ scale: addPress.scale }] }]}
            activeOpacity={0.9}
          >
            <Text style={styles.addBtnText}>+ Post</Text>
          </AnimatedTouchable>
        ) : (
          <View style={{ width: 60 }} />
        )}
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={events}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderEvent}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No events for you yet.</Text>
              <Text style={styles.emptySubtitle}>
                Moderators will post events specific to your university/faculty.
              </Text>
            </View>
          }
        />
      )}

      {/* Attendees Modal */}
      <Modal
        visible={attendeeModalVisible}
        animationType="slide"
        onRequestClose={() => setAttendeeModalVisible(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          <View style={styles.modalHeader}>
            <AnimatedTouchable
              onPress={() => setAttendeeModalVisible(false)}
              onPressIn={modalBackPress.onPressIn}
              onPressOut={modalBackPress.onPressOut}
              style={{ transform: [{ scale: modalBackPress.scale }] }}
              activeOpacity={0.9}
            >
              <Text style={styles.backBtnText}>← Back</Text>
            </AnimatedTouchable>
            <Text style={styles.modalTitle} numberOfLines={1}>{attendeeEventTitle}</Text>
            <View style={{ width: 50 }} />
          </View>
          {attendeesLoading ? (
            <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
          ) : attendees.length === 0 ? (
            <Text style={styles.emptyText}>No attendees yet.</Text>
          ) : (
            <FlatList
              data={attendees}
              keyExtractor={(item, idx) => `${item.user?.username || idx}-${idx}`}
              renderItem={({ item }) => {
                const u = item.user || {};
                const displayName = u.full_name || u.username || 'User';
                const badge = calculateAcademicStatus(u);
                const isGoing = item.status === 'going';
                return (
                  <View style={styles.attendeeRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.attendeeName}>{displayName}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                        <View style={[styles.badgeInline, { backgroundColor: badge.badgeBg }]}>
                          <Text style={[styles.badgeInlineText, { color: badge.badgeColor }]}>
                            {badge.badgeLabel}
                          </Text>
                        </View>
                        {u.faculty ? (
                          <Text style={styles.attendeeMeta}>  📚 {u.faculty}</Text>
                        ) : null}
                      </View>
                    </View>
                    <View style={[
                      styles.statusTag,
                      isGoing ? styles.statusTagGoing : styles.statusTagInterested
                    ]}>
                      <Text style={[
                        styles.statusTagText,
                        isGoing ? { color: '#059669' } : { color: '#b45309' }
                      ]}>
                        {isGoing ? '✅ Going' : '👍 Interested'}
                      </Text>
                    </View>
                  </View>
                );
              }}
              contentContainerStyle={{ padding: 15 }}
            />
          )}
        </SafeAreaView>
      </Modal>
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
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 15 },
  card: { 
    backgroundColor: '#ffffff', padding: 15, borderRadius: 15, marginBottom: 15, 
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, 
    shadowRadius: 5, elevation: 2 
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  dateBadge: { backgroundColor: '#e0e7ff', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  dateText: { color: '#4338ca', fontSize: 12, fontWeight: 'bold' },
  facultyTag: { backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  facultyTagText: { color: '#92400e', fontSize: 11, fontWeight: 'bold' },
  title: { fontSize: 18, fontWeight: 'bold', color: '#1e293b', marginBottom: 10 },
  infoRow: { flexDirection: 'row', marginBottom: 10, flexWrap: 'wrap' },
  infoText: { fontSize: 13, color: '#64748b', marginRight: 15, marginBottom: 5 },
  description: { fontSize: 14, color: '#475569', lineHeight: 20, marginBottom: 12 },
  creatorRow: { 
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', 
    borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 10, flexWrap: 'wrap' 
  },
  creatorText: { fontSize: 11, color: '#94a3b8', fontStyle: 'italic', textTransform: 'capitalize', flex: 1 },
  badgeInline: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 10, marginLeft: 6 },
  badgeInlineText: { fontSize: 10, fontWeight: 'bold' },
  rsvpSection: { flexDirection: 'row', marginTop: 12 },
  rsvpBtn: { 
    flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center', 
    borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#fff', marginHorizontal: 4 
  },
  rsvpBtnGoingActive: { backgroundColor: '#dcfce7', borderColor: '#10b981' },
  rsvpBtnInterestedActive: { backgroundColor: '#fef3c7', borderColor: '#f59e0b' },
  rsvpBtnText: { fontSize: 13, fontWeight: 'bold', color: '#475569' },
  rsvpBtnTextActive: { color: '#1e293b' },
  viewAttendeesBtn: { marginTop: 10, paddingVertical: 8, alignItems: 'center' },
  viewAttendeesText: { fontSize: 13, color: '#8b5cf6', fontWeight: 'bold' },
  emptyState: { alignItems: 'center', marginTop: 60, paddingHorizontal: 30 },
  emptyTitle: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', marginBottom: 8 },
  emptySubtitle: { fontSize: 13, color: '#64748b', textAlign: 'center', lineHeight: 20 },
  emptyText: { textAlign: 'center', color: '#64748b', marginTop: 40 },

  modalHeader: { 
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', 
    padding: 15, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' 
  },
  modalTitle: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', flex: 1, textAlign: 'center' },
  attendeeRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    padding: 15, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: '#e2e8f0',
  },
  attendeeName: { fontSize: 14, fontWeight: 'bold', color: '#1e293b' },
  attendeeMeta: { fontSize: 11, color: '#64748b' },
  statusTag: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  statusTagGoing: { backgroundColor: '#dcfce7' },
  statusTagInterested: { backgroundColor: '#fef3c7' },
  statusTagText: { fontSize: 11, fontWeight: 'bold' },
});