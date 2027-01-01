import React, { useState, useMemo } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, Modal, Animated, TextInput, ScrollView
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';
import { usePressAnimation } from '../lib/AnimatedCard';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

function parseEventDate(dateStr) {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  let d = new Date(s);
  if (!isNaN(d.getTime())) return d;
  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) {
    d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

/** Event card — extracted to safely host hooks for its buttons */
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

/** Filter chip (used in horizontal faculty filter) */
function FilterChip({ text, active, onPress }) {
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

/** Filter tab button */
function FilterTab({ label, active, onPress }) {
  const { scale, onPressIn, onPressOut } = usePressAnimation(0.96);
  return (
    <AnimatedTouchable
      style={[styles.tabBtn, active && styles.tabBtnActive, { transform: [{ scale }] }]}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      activeOpacity={0.9}
    >
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
    </AnimatedTouchable>
  );
}

export default function EventsScreen({ navigation }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [isModerator, setIsModerator] = useState(false);
  const [myRsvps, setMyRsvps] = useState({});
  const [rsvpCounts, setRsvpCounts] = useState({});

  // Filters
  const [activeTab, setActiveTab] = useState('upcoming'); // 'upcoming' | 'past' | 'all'
  const [selectedFaculty, setSelectedFaculty] = useState(null); // null | '__campus_wide__' | faculty name
  const [searchQuery, setSearchQuery] = useState('');

  // Attendee Modal
  const [attendeeModalVisible, setAttendeeModalVisible] = useState(false);
  const [attendees, setAttendees] = useState([]);
  const [attendeesLoading, setAttendeesLoading] = useState(false);
  const [attendeeEventTitle, setAttendeeEventTitle] = useState('');

  // press scales
  const backPress = usePressAnimation(0.92);
  const addPress = usePressAnimation(0.93);
  const modalBackPress = usePressAnimation(0.92);
  const clearSearchPress = usePressAnimation(0.9);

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

  // Unique faculties for filter
  const availableFaculties = useMemo(() => {
    const set = new Set();
    events.forEach(e => { if (e.target_faculty) set.add(e.target_faculty); });
    return [...set].sort();
  }, [events]);

  const hasCampusWide = useMemo(
    () => events.some(e => !e.target_faculty),
    [events]
  );

  // Apply filters
  const filteredEvents = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const q = searchQuery.trim().toLowerCase();

    return events.filter(e => {
      if (activeTab !== 'all') {
        const d = parseEventDate(e.event_date);
        if (d) {
          const isPast = d.getTime() < today.getTime();
          if (activeTab === 'upcoming' && isPast) return false;
          if (activeTab === 'past' && !isPast) return false;
        } else if (activeTab === 'past') {
          return false;
        }
      }

      if (selectedFaculty) {
        if (selectedFaculty === '__campus_wide__') {
          if (e.target_faculty) return false;
        } else if ((e.target_faculty || '') !== selectedFaculty) {
          return false;
        }
      }

      if (q) {
        const creatorName = e.creator?.full_name || e.creator?.username || '';
        const hay = `${e.title || ''} ${e.description || ''} ${e.location || ''} ${e.target_faculty || ''} ${creatorName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [events, activeTab, selectedFaculty, searchQuery]);

  const hasActiveFilters = !!selectedFaculty || searchQuery.trim().length > 0;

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

      {/* Tabs: Upcoming / Past / All */}
      <View style={styles.tabRow}>
        <FilterTab label="📅 Upcoming" active={activeTab === 'upcoming'} onPress={() => setActiveTab('upcoming')} />
        <FilterTab label="🕓 Past" active={activeTab === 'past'} onPress={() => setActiveTab('past')} />
        <FilterTab label="📋 All" active={activeTab === 'all'} onPress={() => setActiveTab('all')} />
      </View>

      {/* Search box */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search events by title, location..."
          placeholderTextColor="#94a3b8"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <AnimatedTouchable
            style={[styles.clearSearchBtn, { transform: [{ scale: clearSearchPress.scale }] }]}
            onPress={() => setSearchQuery('')}
            onPressIn={clearSearchPress.onPressIn}
            onPressOut={clearSearchPress.onPressOut}
            activeOpacity={0.9}
          >
            <Text style={styles.clearSearchText}>✕</Text>
          </AnimatedTouchable>
        )}
      </View>

      {/* Faculty Filter Chips */}
      {(availableFaculties.length > 0 || hasCampusWide) && (
        <View style={styles.chipsWrapper}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 15, paddingVertical: 8 }}>
            <FilterChip text="All" active={!selectedFaculty} onPress={() => setSelectedFaculty(null)} />
            {hasCampusWide && (
              <FilterChip
                text="🏛️ Campus-wide"
                active={selectedFaculty === '__campus_wide__'}
                onPress={() => setSelectedFaculty('__campus_wide__')}
              />
            )}
            {availableFaculties.map((fac) => (
              <FilterChip
                key={fac}
                text={`📚 ${fac}`}
                active={selectedFaculty === fac}
                onPress={() => setSelectedFaculty(fac)}
              />
            ))}
          </ScrollView>
        </View>
      )}

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={filteredEvents}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderEvent}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>
                {hasActiveFilters
                  ? 'No events match your filters.'
                  : activeTab === 'upcoming'
                  ? 'No upcoming events.'
                  : activeTab === 'past'
                  ? 'No past events found.'
                  : 'No events for you yet.'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {hasActiveFilters
                  ? 'Try clearing filters or switching tabs.'
                  : 'Moderators will post events specific to your university/faculty.'}
              </Text>
              {hasActiveFilters && (
                <TouchableOpacity
                  style={styles.resetFiltersBtn}
                  onPress={() => { setSelectedFaculty(null); setSearchQuery(''); }}
                >
                  <Text style={styles.resetFiltersText}>Clear Filters</Text>
                </TouchableOpacity>
              )}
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

  tabRow: {
    flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8,
    backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
  },
  tabBtn: {
    flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 10,
    marginHorizontal: 3, backgroundColor: '#f1f5f9',
  },
  tabBtnActive: { backgroundColor: '#ede9fe' },
  tabText: { fontSize: 12, fontWeight: 'bold', color: '#64748b' },
  tabTextActive: { color: '#6d28d9' },

  searchContainer: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 15, paddingVertical: 8,
    backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  searchInput: {
    flex: 1, backgroundColor: '#f1f5f9', borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 9, fontSize: 14, color: '#1e293b',
  },
  clearSearchBtn: {
    marginLeft: 8, width: 32, height: 32, borderRadius: 16,
    backgroundColor: '#fee2e2', justifyContent: 'center', alignItems: 'center',
  },
  clearSearchText: { color: '#dc2626', fontWeight: 'bold', fontSize: 14 },

  chipsWrapper: {
    backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
  },
  chip: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16,
    backgroundColor: '#f1f5f9', marginRight: 8, borderWidth: 1, borderColor: '#e2e8f0',
  },
  chipActive: { backgroundColor: '#8b5cf6', borderColor: '#8b5cf6' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  chipTextActive: { color: '#fff', fontWeight: 'bold' },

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
  resetFiltersBtn: {
    marginTop: 16, backgroundColor: '#e0e7ff',
    paddingVertical: 10, paddingHorizontal: 20, borderRadius: 10,
  },
  resetFiltersText: { color: '#4338ca', fontWeight: 'bold' },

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