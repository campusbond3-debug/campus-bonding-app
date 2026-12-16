import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { supabase } from '../lib/supabase';

export default function RequestsScreen({ navigation }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchRequests();
  }, []);

  async function fetchRequests() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // নিজের কাছে আসা পেন্ডিং রিকোয়েস্টগুলো খোঁজা (সাথে প্রেরকের ইমেইল ও রোল নিয়ে আসা)
      const { data, error } = await supabase
        .from('connections')
        .select(`
          id,
          status,
          sender:sender_id (email, role)
        `)
        .eq('receiver_id', user.id)
        .eq('status', 'pending');

      if (error) throw error;
      setRequests(data || []);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function updateRequestStatus(requestId, newStatus) {
    try {
      const { error } = await supabase
        .from('connections')
        .update({ status: newStatus })
        .eq('id', requestId);

      if (error) throw error;
      
      // স্ট্যাটাস আপডেট হওয়ার পর লিস্ট থেকে সেই রিকোয়েস্টটি সরিয়ে ফেলা
      setRequests(requests.filter(req => req.id !== requestId));
      Alert.alert("Success", `Request ${newStatus} successfully!`);
      
    } catch (error) {
      Alert.alert('Error', error.message);
    }
  }

  const renderRequest = ({ item }) => {
    const senderEmail = item.sender?.email || 'Unknown';
    const firstLetter = senderEmail.charAt(0).toUpperCase();
    const displayName = senderEmail.split('@')[0];
    const senderRole = item.sender?.role || 'User';

    let roleEmoji = '🌟';
    if (senderRole === 'junior') roleEmoji = '🌱';
    if (senderRole === 'teacher') roleEmoji = '👨‍🏫';

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{firstLetter}</Text>
          </View>
          <View style={styles.info}>
            <Text style={styles.name}>{displayName}</Text>
            <Text style={styles.role}>{roleEmoji} {senderRole}</Text>
          </View>
        </View>
        
        <View style={styles.actionButtons}>
          <TouchableOpacity 
            style={[styles.btn, styles.rejectBtn]} 
            onPress={() => updateRequestStatus(item.id, 'rejected')}
          >
            <Text style={styles.rejectText}>Reject</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.btn, styles.acceptBtn]} 
            onPress={() => updateRequestStatus(item.id, 'accepted')}
          >
            <Text style={styles.acceptText}>Accept</Text>
          </TouchableOpacity>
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#1e293b' },
  headerRightSpace: { width: 50 },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 20 },
  card: { backgroundColor: '#ffffff', padding: 15, borderRadius: 15, marginBottom: 15, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 5, elevation: 2 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  avatar: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#3b82f6', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  avatarText: { color: '#ffffff', fontSize: 20, fontWeight: 'bold' },
  info: { flex: 1 },
  name: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', textTransform: 'capitalize' },
  role: { fontSize: 12, color: '#64748b', marginTop: 3, textTransform: 'capitalize' },
  actionButtons: { flexDirection: 'row', justifyContent: 'space-between' },
  btn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  rejectBtn: { backgroundColor: '#fee2e2', marginRight: 10 },
  rejectText: { color: '#ef4444', fontWeight: 'bold' },
  acceptBtn: { backgroundColor: '#10b981' },
  acceptText: { color: '#ffffff', fontWeight: 'bold' },
  emptyState: { alignItems: 'center', marginTop: 50 },
  emptyText: { fontSize: 16, color: '#64748b' },
});