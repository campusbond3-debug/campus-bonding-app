import React, { useState } from 'react';
import {
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity,
  Alert, ActivityIndicator, Platform, Image, Modal, TextInput
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';

export default function ManageTvScreen({ navigation }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('pending');
  const [processingId, setProcessingId] = useState(null);

  const [rejectModalVisible, setRejectModalVisible] = useState(false);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  useFocusEffect(
    React.useCallback(() => {
      fetchPosts();
    }, [])
  );

  async function fetchPosts() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from('profiles')
        .select('is_super_admin')
        .eq('id', user.id)
        .single();
      if (!profile?.is_super_admin) {
        Alert.alert('Access Denied', 'Super Admin only.');
        navigation.goBack();
        return;
      }

      const { data, error } = await supabase
        .from('campus_tv_posts')
        .select(`
          *,
          author:user_id (
            full_name, username, role, account_type, academic_badge,
            admission_year, degree_duration_years, semester_duration_months,
            university:university_id (name, short_name)
          )
        `)
        .in('status', ['pending', 'approved', 'rejected'])
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) throw error;
      setPosts(data || []);
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleApprove(post) {
    setProcessingId(post.id);
    try {
      const { error } = await supabase.rpc('approve_tv_post', { p_post_id: post.id });
      if (error) throw error;
      Alert.alert('Approved ✅', 'Post is now live on Campus TV.');
      fetchPosts();
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setProcessingId(null);
    }
  }

  function openReject(post) {
    setRejectTarget(post);
    setRejectReason('');
    setRejectModalVisible(true);
  }

  async function submitReject() {
    if (!rejectTarget) return;
    setProcessingId(rejectTarget.id);
    const target = rejectTarget;
    setRejectModalVisible(false);
    try {
      const { error } = await supabase.rpc('reject_tv_post', {
        p_post_id: target.id,
        p_reason: rejectReason.trim() || 'Not approved',
      });
      if (error) throw error;

      // Cleanup storage image on rejection
      if (target.image_path) {
        try { await supabase.storage.from('campus-tv').remove([target.image_path]); } catch (_) {}
      }

      Alert.alert('Rejected', 'Post has been rejected and image removed.');
      fetchPosts();
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setProcessingId(null);
      setRejectTarget(null);
    }
  }

  function handleRemove(post) {
    Alert.alert(
      'Remove from Campus TV',
      'This will permanently delete the post and its image from TV. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setProcessingId(post.id);
            try {
              if (post.image_path) {
                try { await supabase.storage.from('campus-tv').remove([post.image_path]); } catch (_) {}
              }
              const { error } = await supabase.rpc('delete_tv_post', { p_post_id: post.id });
              if (error) throw error;
              Alert.alert('Removed ✅', 'Post has been removed from Campus TV.');
              fetchPosts();
            } catch (e) {
              Alert.alert('Error', e.message);
            } finally {
              setProcessingId(null);
            }
          }
        }
      ]
    );
  }

  async function handleToggleAnnouncement(post) {
    setProcessingId(post.id);
    try {
      const next = !post.is_announcement;
      const { error } = await supabase.rpc('toggle_tv_announcement', {
        p_post_id: post.id,
        p_is_announcement: next,
      });
      if (error) throw error;
      fetchPosts();
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setProcessingId(null);
    }
  }

  const filteredPosts = posts.filter(p => {
    if (activeTab === 'pending') return p.status === 'pending';
    return true;
  });

  const pendingCount = posts.filter(p => p.status === 'pending').length;

  const renderPost = ({ item }) => {
    const url = item.image_path
      ? supabase.storage.from('campus-tv').getPublicUrl(item.image_path).data.publicUrl
      : null;
    const author = item.author || {};
    const badge = calculateAcademicStatus(author);
    const displayName = author.full_name || author.username || 'User';
    const uniShort = author.university?.short_name || author.university?.name || '';
    const isPending = item.status === 'pending';
    const isApproved = item.status === 'approved';
    const isRejected = item.status === 'rejected';

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.authorName}>{displayName}</Text>
            <Text style={styles.authorMeta}>
              {uniShort ? `🏛️ ${uniShort}` : ''} {badge ? `• ${badge.badgeLabel}` : ''}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <View style={[
              styles.statusBadge,
              isPending && styles.badgePending,
              isApproved && styles.badgeApproved,
              isRejected && styles.badgeRejected,
            ]}>
              <Text style={styles.statusBadgeText}>
                {isPending ? '⏳ Pending' : isApproved ? '✅ Approved' : '❌ Rejected'}
              </Text>
            </View>
            {item.is_announcement && (
              <View style={styles.announceBadge}>
                <Text style={styles.announceBadgeText}>📢 Notice</Text>
              </View>
            )}
          </View>
        </View>

        {url ? (
          <Image source={{ uri: url }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={styles.textOnlyBox}>
            <Text style={styles.textOnlyLabel}>📢 Text-only Notice</Text>
          </View>
        )}

        <Text style={styles.caption}>"{item.caption}"</Text>

        {isRejected && item.rejection_reason && (
          <Text style={styles.rejectReason}>Reason: {item.rejection_reason}</Text>
        )}

        {isPending && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.rejectBtn}
              onPress={() => openReject(item)}
              disabled={processingId === item.id}
            >
              <Text style={styles.rejectBtnText}>Reject</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.approveBtn}
              onPress={() => handleApprove(item)}
              disabled={processingId === item.id}
            >
              {processingId === item.id
                ? <ActivityIndicator size="small" color="#fff" />
                : <Text style={styles.approveBtnText}>Approve</Text>}
            </TouchableOpacity>
          </View>
        )}

        {isApproved && (
          <>
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={styles.toggleAnnounceBtn}
                onPress={() => handleToggleAnnouncement(item)}
                disabled={processingId === item.id}
              >
                <Text style={styles.toggleAnnounceText}>
                  {item.is_announcement ? '📸 Make Normal' : '📢 Mark as Notice'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.removeBtn}
                onPress={() => handleRemove(item)}
                disabled={processingId === item.id}
              >
                <Text style={styles.removeBtnText}>🗑️ Remove</Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        {isRejected && (
          <TouchableOpacity
            style={styles.removeBtnWide}
            onPress={() => handleRemove(item)}
            disabled={processingId === item.id}
          >
            <Text style={styles.removeBtnText}>🗑️ Delete Permanently</Text>
          </TouchableOpacity>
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
        <Text style={styles.headerTitle}>📺 Campus TV Approvals</Text>
        <View style={{ width: 50 }} />
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'pending' && styles.tabBtnActive]}
          onPress={() => setActiveTab('pending')}
        >
          <Text style={[styles.tabText, activeTab === 'pending' && styles.tabTextActive]}>
            ⏳ Pending ({pendingCount})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'all' && styles.tabBtnActive]}
          onPress={() => setActiveTab('all')}
        >
          <Text style={[styles.tabText, activeTab === 'all' && styles.tabTextActive]}>
            📋 All ({posts.length})
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={filteredPosts}
          keyExtractor={(item) => item.id}
          renderItem={renderPost}
          contentContainerStyle={{ padding: 15 }}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {activeTab === 'pending' ? 'No pending submissions.' : 'No posts yet.'}
            </Text>
          }
        />
      )}

      <Modal
        visible={rejectModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setRejectModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Reject Submission</Text>
            <Text style={styles.modalSub}>Reason (optional)</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. blurry image, inappropriate content..."
              placeholderTextColor="#94a3b8"
              value={rejectReason}
              onChangeText={setRejectReason}
              multiline
              maxLength={200}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => setRejectModalVisible(false)}
              >
                <Text style={{ color: '#64748b', fontWeight: 'bold' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalConfirm} onPress={submitReject}>
                <Text style={{ color: '#fff', fontWeight: 'bold' }}>Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  headerTitle: { fontSize: 16, fontWeight: 'bold', color: '#1e293b' },

  tabRow: {
    flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8,
    backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
  },
  tabBtn: {
    flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10,
    marginHorizontal: 4, backgroundColor: '#f1f5f9',
  },
  tabBtnActive: { backgroundColor: '#ede9fe' },
  tabText: { fontSize: 13, fontWeight: 'bold', color: '#64748b' },
  tabTextActive: { color: '#6d28d9' },

  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { textAlign: 'center', color: '#64748b', marginTop: 40, fontSize: 14 },

  card: {
    backgroundColor: '#fff', padding: 12, borderRadius: 14, marginBottom: 12,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  cardHeader: {
    flexDirection: 'row', alignItems: 'center',
    marginBottom: 8, justifyContent: 'space-between',
  },
  authorName: { fontSize: 14, fontWeight: 'bold', color: '#1e293b' },
  authorMeta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  badgePending: { backgroundColor: '#fef3c7' },
  badgeApproved: { backgroundColor: '#dcfce7' },
  badgeRejected: { backgroundColor: '#fee2e2' },
  statusBadgeText: { fontSize: 11, fontWeight: 'bold', color: '#1e293b' },

  announceBadge: {
    marginTop: 4, backgroundColor: '#fef3c7',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8,
    borderWidth: 1, borderColor: '#f59e0b',
  },
  announceBadgeText: { fontSize: 10, fontWeight: 'bold', color: '#92400e' },

  image: { width: '100%', aspectRatio: 16 / 9, borderRadius: 10, backgroundColor: '#e2e8f0', marginBottom: 10 },
  textOnlyBox: {
    width: '100%', paddingVertical: 24, alignItems: 'center',
    backgroundColor: '#fef3c7', borderRadius: 10, marginBottom: 10,
    borderWidth: 1, borderColor: '#fde68a',
  },
  textOnlyLabel: { fontSize: 13, fontWeight: 'bold', color: '#92400e' },

  caption: { fontSize: 14, color: '#1e293b', lineHeight: 20, fontStyle: 'italic', marginBottom: 8 },
  rejectReason: { fontSize: 12, color: '#991b1b', marginBottom: 8 },

  actionRow: { flexDirection: 'row', marginTop: 8 },
  rejectBtn: {
    flex: 1, backgroundColor: '#fee2e2', paddingVertical: 10,
    borderRadius: 10, alignItems: 'center', marginRight: 6,
  },
  rejectBtnText: { color: '#dc2626', fontWeight: 'bold', fontSize: 13 },
  approveBtn: {
    flex: 1, backgroundColor: '#10b981', paddingVertical: 10,
    borderRadius: 10, alignItems: 'center', marginLeft: 6,
  },
  approveBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },

  toggleAnnounceBtn: {
    flex: 1, backgroundColor: '#fffbeb', paddingVertical: 9,
    borderRadius: 10, alignItems: 'center', marginRight: 6,
    borderWidth: 1, borderColor: '#f59e0b',
  },
  toggleAnnounceText: { color: '#92400e', fontWeight: 'bold', fontSize: 12 },
  removeBtn: {
    flex: 1, backgroundColor: '#fee2e2', paddingVertical: 9,
    borderRadius: 10, alignItems: 'center', marginLeft: 6,
    borderWidth: 1, borderColor: '#fecaca',
  },
  removeBtnWide: {
    backgroundColor: '#fee2e2', paddingVertical: 10, borderRadius: 10,
    alignItems: 'center', marginTop: 8,
  },
  removeBtnText: { color: '#dc2626', fontWeight: 'bold', fontSize: 13 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalBox: { width: '88%', backgroundColor: '#fff', borderRadius: 15, padding: 20 },
  modalTitle: { fontSize: 17, fontWeight: 'bold', color: '#1e293b' },
  modalSub: { fontSize: 13, color: '#64748b', marginTop: 6, marginBottom: 8 },
  modalInput: {
    backgroundColor: '#f1f5f9', borderRadius: 10, padding: 12,
    fontSize: 14, color: '#1e293b', minHeight: 80, textAlignVertical: 'top',
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 14 },
  modalCancel: { paddingVertical: 10, paddingHorizontal: 20, marginRight: 8 },
  modalConfirm: { backgroundColor: '#dc2626', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 10 },
});