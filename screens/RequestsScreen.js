import React, { useState, useEffect, useCallback } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, Image, Animated 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';
import { usePressAnimation } from '../lib/AnimatedCard';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

function RequestCard({ item, processing, onAccept, onReject }) {
  const acceptPress = usePressAnimation(0.95);
  const rejectPress = usePressAnimation(0.95);

  const s = item.sender || {};
  const displayName = s.full_name || s.username || (s.email ? s.email.split('@')[0] : 'User');
  const firstLetter = (displayName || 'U').charAt(0).toUpperCase();
  const badge = calculateAcademicStatus(s);
  const uniShort = s.university?.short_name || s.university?.name || '';

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        {s.avatar_url ? (
          <Image source={{ uri: s.avatar_url }} style={styles.avatarImage} />
        ) : (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{firstLetter}</Text>
          </View>
        )}
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>{displayName}</Text>
          {s.username ? (
            <Text style={styles.username}>@{s.username}</Text>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
            <View style={[styles.badgeInline, { backgroundColor: badge.badgeBg }]}>
              <Text style={[styles.badgeInlineText, { color: badge.badgeColor }]}>
                {badge.badgeLabel}
              </Text>
            </View>
            {uniShort ? (
              <Text style={styles.metaText}>  🏛️ {uniShort}</Text>
            ) : null}
          </View>
        </View>
      </View>

      <View style={styles.actionButtons}>
        <AnimatedTouchable
          style={[styles.btn, styles.rejectBtn, { transform: [{ scale: rejectPress.scale }] }]}
          onPress={onReject}
          onPressIn={rejectPress.onPressIn}
          onPressOut={rejectPress.onPressOut}
          activeOpacity={0.9}
          disabled={processing}
        >
          <Text style={styles.rejectText}>{processing ? '...' : 'Reject'}</Text>
        </AnimatedTouchable>
        <AnimatedTouchable
          style={[styles.btn, styles.acceptBtn, { transform: [{ scale: acceptPress.scale }] }]}
          onPress={onAccept}
          onPressIn={acceptPress.onPressIn}
          onPressOut={acceptPress.onPressOut}
          activeOpacity={0.9}
          disabled={processing}
        >
          <Text style={styles.acceptText}>{processing ? '...' : 'Accept'}</Text>
        </AnimatedTouchable>
      </View>
    </View>
  );
}

export default function RequestsScreen({ navigation }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);

  useFocusEffect(
    useCallback(() => {
      fetchRequests();
    }, [])
  );

  async function fetchRequests() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('connections')
        .select(`
          id,
          status,
          created_at,
          sender:sender_id (
            id, full_name, username, email, role, account_type, avatar_url,
            academic_badge, admission_year, degree_duration_years, semester_duration_months,
            university:university_id (name, short_name)
          )
        `)
        .eq('receiver_id', user.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setRequests(data || []);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function respond(requestId, accept) {
    setProcessingId(requestId);
    try {
      const { data, error } = await supabase.rpc('respond_connection_request', {
        p_connection_id: requestId,
        p_accept: accept,
      });
      if (error) throw error;

      setRequests((prev) => prev.filter((r) => r.id !== requestId));
      Alert.alert(
        accept ? 'Accepted ✅' : 'Rejected',
        accept
          ? 'Connection request accepted. You can now chat from Connections.'
          : 'Connection request rejected.'
      );
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setProcessingId(null);
    }
  }

  const renderRequest = ({ item }) => (
    <RequestCard
      item={item}
      processing={processingId === item.id}
      onAccept={() => respond(item.id, true)}
      onReject={() => respond(item.id, false)}
    />
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Requests</Text>
        <View style={styles.headerRightSpace} />
      </View>

      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color="#8b5cf6" />
        </View>
      ) : (
        <FlatList
          data={requests}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderRequest}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={{ fontSize: 40, marginBottom: 10 }}>📭</Text>
              <Text style={styles.emptyText}>No pending requests.</Text>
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
    padding: 20, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
    paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#1e293b' },
  headerRightSpace: { width: 50 },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 20 },

  card: {
    backgroundColor: '#ffffff', padding: 15, borderRadius: 15, marginBottom: 15,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05, shadowRadius: 5, elevation: 2,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  avatar: {
    width: 50, height: 50, borderRadius: 25, backgroundColor: '#3b82f6',
    justifyContent: 'center', alignItems: 'center', marginRight: 15,
  },
  avatarImage: { width: 50, height: 50, borderRadius: 25, marginRight: 15, backgroundColor: '#e2e8f0' },
  avatarText: { color: '#ffffff', fontSize: 20, fontWeight: 'bold' },
  info: { flex: 1 },
  name: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', textTransform: 'capitalize' },
  username: { fontSize: 12, color: '#64748b', marginTop: 2 },
  metaText: { fontSize: 11, color: '#64748b' },
  badgeInline: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 10 },
  badgeInlineText: { fontSize: 10, fontWeight: 'bold' },

  actionButtons: { flexDirection: 'row', justifyContent: 'space-between' },
  btn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  rejectBtn: { backgroundColor: '#fee2e2', marginRight: 10 },
  rejectText: { color: '#ef4444', fontWeight: 'bold' },
  acceptBtn: { backgroundColor: '#10b981' },
  acceptText: { color: '#ffffff', fontWeight: 'bold' },
  emptyState: { alignItems: 'center', marginTop: 60 },
  emptyText: { fontSize: 16, color: '#64748b' },
});