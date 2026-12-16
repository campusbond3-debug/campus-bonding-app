import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  Alert, ActivityIndicator, Platform 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';

export default function EventsScreen({ navigation }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState(null);

  useFocusEffect(
    React.useCallback(() => {
      fetchEvents();
    }, [])
  );

  async function fetchEvents() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setCurrentUserId(user.id);

      const { data, error } = await supabase
        .from('events')
        .select(`
          *,
          creator:creator_id (
            email, role, full_name, username, account_type, academic_badge,
            admission_year, degree_duration_years, semester_duration_months,
            university:university_id (name, short_name)
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setEvents(data || []);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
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

  const renderEvent = ({ item }) => {
    const creator = item.creator || {};
    const status = calculateAcademicStatus(creator);
    const creatorName = creator.full_name || creator.username || (creator.email ? creator.email.split('@')[0] : 'Admin');
    const uniShort = creator.university?.short_name || creator.university?.name || '';
    const isMyEvent = item.creator_id === currentUserId;

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.dateBadge}>
            <Text style={styles.dateText}>{item.event_date}</Text>
          </View>
          {isMyEvent && (
            <TouchableOpacity onPress={() => handleDelete(item.id)}>
              <Text style={{ fontSize: 18 }}>🗑️</Text>
            </TouchableOpacity>
          )}
        </View>
        
        <Text style={styles.title}>{item.title}</Text>
        
        <View style={styles.infoRow}>
          <Text style={styles.infoText}>⏰ {item.event_time || 'All Day'}</Text>
          <Text style={styles.infoText}>📍 {item.location || 'TBA'}</Text>
        </View>
        
        {item.description ? (
          <Text style={styles.description} numberOfLines={3}>{item.description}</Text>
        ) : null}
        
        <View style={styles.creatorRow}>
          <Text style={styles.creatorText}>
            Posted by: {creatorName} {uniShort ? `• 🏛️ ${uniShort}` : ''}
          </Text>
          <View style={[styles.badgeInline, { backgroundColor: status.badgeBg }]}>
            <Text style={[styles.badgeInlineText, { color: status.badgeColor }]}>
              {status.badgeLabel}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Campus Events</Text>
        <TouchableOpacity onPress={() => navigation.navigate('CreateEvent')} style={styles.addBtn}>
          <Text style={styles.addBtnText}>+ Post</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={events}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderEvent}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<Text style={styles.emptyText}>No upcoming events.</Text>}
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
  emptyText: { textAlign: 'center', color: '#94a3b8', marginTop: 50 },
});