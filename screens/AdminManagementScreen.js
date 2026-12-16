import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  TextInput, Alert, ActivityIndicator, Platform 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';

export default function AdminManagementScreen({ navigation }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useFocusEffect(
    React.useCallback(() => {
      fetchUsers();
    }, [])
  );

  async function fetchUsers() {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('profiles')
        .select(`
          id, full_name, username, email, role, account_type,
          is_admin, is_super_admin, moderator_university_id,
          university_id,
          university:university_id (name, short_name)
        `)
        .order('full_name', { ascending: true });

      if (error) throw error;
      setUsers(data || []);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function toggleModerator(user) {
    if (user.is_super_admin) {
      return Alert.alert('Not Allowed', 'Super Admin cannot be modified.');
    }

    if (!user.is_admin) {
      if (!user.university_id) {
        return Alert.alert('No University', 'This user has no university assigned.');
      }

      Alert.alert(
        'Make Moderator',
        `Assign ${user.full_name || user.username} as moderator for ${user.university?.name || 'their university'}?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Make Moderator',
            onPress: async () => {
              const { error } = await supabase
                .from('profiles')
                .update({
                  is_admin: true,
                  moderator_university_id: user.university_id,
                })
                .eq('id', user.id);

              if (error) Alert.alert('Error', error.message);
              else {
                Alert.alert('Success', 'User promoted to Moderator.');
                fetchUsers();
              }
            }
          }
        ]
      );
    } else {
      Alert.alert(
        'Remove Moderator',
        `Remove moderator privileges from ${user.full_name || user.username}?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: async () => {
              const { error } = await supabase
                .from('profiles')
                .update({
                  is_admin: false,
                  moderator_university_id: null,
                })
                .eq('id', user.id);

              if (error) Alert.alert('Error', error.message);
              else {
                Alert.alert('Success', 'Moderator privileges removed.');
                fetchUsers();
              }
            }
          }
        ]
      );
    }
  }

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.full_name || '').toLowerCase().includes(q) ||
      (u.username || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q)
    );
  });

  const renderUser = ({ item }) => {
    const name = item.full_name || item.username || item.email;
    const uni = item.university?.short_name || item.university?.name || 'No University';

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.meta}>@{item.username} • {item.email}</Text>
            <Text style={styles.meta}>🏛️ {uni} • {item.account_type}</Text>
          </View>
          {item.is_super_admin && (
            <View style={styles.superBadge}>
              <Text style={styles.superBadgeText}>👑 Super</Text>
            </View>
          )}
          {!item.is_super_admin && item.is_admin && (
            <View style={styles.modBadge}>
              <Text style={styles.modBadgeText}>🛡️ Moderator</Text>
            </View>
          )}
        </View>

        {!item.is_super_admin && (
          item.university_id ? (
            <TouchableOpacity
              style={[
                styles.toggleBtn,
                item.is_admin ? styles.removeBtn : styles.promoteBtn
              ]}
              onPress={() => toggleModerator(item)}
            >
              <Text
                style={[
                  styles.toggleBtnText,
                  item.is_admin && { color: '#dc2626' }
                ]}
              >
                {item.is_admin ? 'Remove Moderator' : 'Make Moderator'}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={[styles.toggleBtn, { backgroundColor: '#e2e8f0' }]}>
              <Text style={[styles.toggleBtnText, { color: '#64748b' }]}>
                No University Assigned
              </Text>
            </View>
          )
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Manage Moderators</Text>
        <View style={{ width: 50 }} />
      </View>

      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name, username, email..."
          placeholderTextColor="#94a3b8"
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
        />
      </View>

      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color="#8b5cf6" />
        </View>
      ) : (
        <FlatList
          data={filteredUsers}
          keyExtractor={(item) => item.id}
          renderItem={renderUser}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={styles.emptyText}>No users found.</Text>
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
    padding: 15, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
    paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  searchContainer: { 
    padding: 15, backgroundColor: '#fff', 
    borderBottomWidth: 1, borderBottomColor: '#f1f5f9' 
  },
  searchInput: {
    backgroundColor: '#f1f5f9', borderRadius: 10, paddingHorizontal: 15,
    paddingVertical: 10, fontSize: 15, color: '#1e293b',
  },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 15 },
  card: {
    backgroundColor: '#fff', padding: 15, borderRadius: 15, marginBottom: 12,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  name: { fontSize: 16, fontWeight: 'bold', color: '#1e293b' },
  meta: { fontSize: 12, color: '#64748b', marginTop: 2 },
  superBadge: { backgroundColor: '#ede9fe', padding: 6, borderRadius: 8, marginLeft: 8 },
  superBadgeText: { fontSize: 11, fontWeight: 'bold', color: '#6d28d9' },
  modBadge: { backgroundColor: '#e0f2fe', padding: 6, borderRadius: 8, marginLeft: 8 },
  modBadgeText: { fontSize: 11, fontWeight: 'bold', color: '#0369a1' },
  toggleBtn: {
    paddingVertical: 10, borderRadius: 10, alignItems: 'center', marginTop: 10,
  },
  promoteBtn: { backgroundColor: '#8b5cf6' },
  removeBtn: { backgroundColor: '#fee2e2' },
  toggleBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  emptyText: { textAlign: 'center', color: '#64748b', marginTop: 40 },
});