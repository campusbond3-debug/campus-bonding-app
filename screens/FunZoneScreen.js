import React, { useState, useCallback } from 'react';
import {
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity,
  ActivityIndicator, Alert, Platform, RefreshControl, Image
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';
import { useSettings } from '../lib/SettingsContext';

export default function FunZoneScreen({ navigation }) {
  const { theme } = useSettings();
  const [activeTab, setActiveTab] = useState('memes'); // 'memes' | 'anonymous'
  const [memes, setMemes] = useState([]);
  const [anonMessages, setAnonMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [currentUserId, setCurrentUserId] = useState(null);

  useFocusEffect(useCallback(() => { loadAll(); }, []));

  async function loadAll() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setCurrentUserId(user.id);

      const { data: posts } = await supabase
        .from('fun_posts')
        .select(`
          *,
          author:user_id (id, full_name, username, avatar_url, role, account_type, academic_badge, admission_year, degree_duration_years, semester_duration_months),
          likes:fun_post_likes (user_id)
        `)
        .order('created_at', { ascending: false })
        .limit(50);

      const enriched = (posts || []).map(p => ({
        ...p,
        liked_by_me: (p.likes || []).some(l => l.user_id === user?.id),
      }));
      setMemes(enriched);

      const { data: msgs } = await supabase
        .from('anonymous_messages')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      setAnonMessages(msgs || []);
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  function onRefresh() {
    setRefreshing(true);
    loadAll();
  }

  // ===== Memes =====
  async function handleLike(post) {
    try {
      const { data, error } = await supabase.rpc('toggle_fun_like', { p_post_id: post.id });
      if (error) throw error;
      setMemes(prev => prev.map(p => p.id === post.id
        ? { ...p, like_count: data.like_count, liked_by_me: data.liked }
        : p));
    } catch (e) { Alert.alert('Error', e.message); }
  }

  function handleMemeMenu(post) {
    const isOwner = post.user_id === currentUserId;
    const buttons = [{ text: 'Cancel', style: 'cancel' }];
    if (isOwner) {
      buttons.push({
        text: '🗑️ Delete Post', style: 'destructive',
        onPress: async () => {
          try {
            await supabase.storage.from('fun-media').remove([post.image_path]);
            const { error } = await supabase.from('fun_posts').delete().eq('id', post.id);
            if (error) throw error;
            setMemes(prev => prev.filter(p => p.id !== post.id));
          } catch (e) { Alert.alert('Error', e.message); }
        }
      });
    } else {
      buttons.push({
        text: '⚠️ Report', style: 'destructive',
        onPress: () => promptReport('fun_post', post.id),
      });
    }
    Alert.alert('Post Options', '', buttons);
  }

  // ===== Report (FIXED) =====
  async function submitReport(sourceType, sourceId, details) {
    try {
      const rpc = sourceType === 'fun_post' ? 'report_fun_post' : 'report_anonymous_message';
      const params = sourceType === 'fun_post'
        ? { p_post_id: sourceId, p_reason: 'inappropriate', p_details: details }
        : { p_message_id: sourceId, p_reason: 'harassment', p_details: details };
      const { error } = await supabase.rpc(rpc, params);
      if (error) throw error;
      Alert.alert('Reported ✅', 'We will review this content shortly.');
    } catch (e) {
      Alert.alert('Report Failed', e.message || 'Unknown error');
    }
  }

  function promptReport(sourceType, sourceId) {
    // FIX: Alert.prompt Android-এও ফাংশন হিসেবে থাকে (no-op),
    // তাই Platform.OS দিয়ে চেক করা হলো।
    if (Platform.OS === 'ios' && Alert.prompt) {
      Alert.prompt(
        'Report',
        'Describe the issue (min 10 chars):',
        async (details) => {
          if (!details || details.trim().length < 10) {
            return Alert.alert('Too short', 'Please write at least 10 characters.');
          }
          await submitReport(sourceType, sourceId, details.trim());
        }
      );
    } else {
      Alert.alert(
        'Report Content',
        'Are you sure you want to report this content? Our moderators will review it.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: '⚠️ Report',
            style: 'destructive',
            onPress: () => submitReport(sourceType, sourceId, 'Reported from mobile app'),
          },
        ]
      );
    }
  }

  // ===== Anonymous =====
  async function handleOpenAnon(msg) {
    if (!msg.is_read) {
      try {
        await supabase.rpc('mark_anonymous_read', { p_message_id: msg.id });
        setAnonMessages(prev => prev.map(m => m.id === msg.id ? { ...m, is_read: true } : m));
      } catch (e) {}
    }
    Alert.alert('🕵️ Anonymous Message', msg.content, [
      { text: 'Close', style: 'cancel' },
      { text: '⚠️ Report', style: 'destructive', onPress: () => promptReport('anonymous', msg.id) },
      {
        text: '🗑️ Delete', style: 'destructive',
        onPress: async () => {
          try {
            const { error } = await supabase.from('anonymous_messages').delete().eq('id', msg.id);
            if (error) throw error;
            setAnonMessages(prev => prev.filter(m => m.id !== msg.id));
          } catch (e) { Alert.alert('Error', e.message); }
        }
      },
    ]);
  }

  // ===== Renderers =====
  const renderMeme = ({ item }) => {
    const a = item.author || {};
    const badge = calculateAcademicStatus(a);
    const displayName = a.full_name || a.username || 'User';
    const imageUrl = supabase.storage.from('fun-media').getPublicUrl(item.image_path).data.publicUrl;

    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onLongPress={() => handleMemeMenu(item)}
        style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
      >
        <View style={styles.authorRow}>
          <View style={styles.avatarSmall}>
            {a.avatar_url
              ? <Image source={{ uri: a.avatar_url }} style={styles.avatarImg} />
              : <Text style={styles.avatarTxt}>{(displayName[0] || '?').toUpperCase()}</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.authorName, { color: theme.text }]}>{displayName}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={[styles.badgeInline, { backgroundColor: badge.badgeBg }]}>
                <Text style={[styles.badgeInlineText, { color: badge.badgeColor }]}>{badge.badgeLabel}</Text>
              </View>
            </View>
          </View>
        </View>

        <Image source={{ uri: imageUrl }} style={styles.memeImg} resizeMode="cover" />

        {item.caption ? (
          <Text style={[styles.caption, { color: theme.text }]}>{item.caption}</Text>
        ) : null}

        <View style={styles.footerRow}>
          <TouchableOpacity style={styles.likeBtn} onPress={() => handleLike(item)}>
            <Text style={{ fontSize: 18 }}>{item.liked_by_me ? '❤️' : '🤍'}</Text>
            <Text style={[styles.likeCount, { color: theme.subText }]}>{item.like_count || 0}</Text>
          </TouchableOpacity>
          <Text style={[styles.hint, { color: theme.subText }]}>Long-press for options</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderAnon = ({ item }) => (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
      onPress={() => handleOpenAnon(item)}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <Text style={{ fontSize: 12, color: theme.subText }}>
          🕵️ Anonymous {item.is_read ? '' : '• ' + '🔴 NEW'}
        </Text>
        <Text style={{ fontSize: 11, color: theme.subText }}>
          {new Date(item.created_at).toLocaleString()}
        </Text>
      </View>
      <Text style={[styles.anonText, { color: theme.text }]} numberOfLines={4}>{item.content}</Text>
    </TouchableOpacity>
  );

  if (loading && memes.length === 0 && anonMessages.length === 0) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>🎉 Fun Zone</Text>
        <TouchableOpacity
          onPress={() => navigation.navigate(activeTab === 'memes' ? 'CreateMeme' : 'SendAnonymous')}
        >
          <Text style={styles.addBtnText}>{activeTab === 'memes' ? '+ Post' : '+ Send'}</Text>
        </TouchableOpacity>
      </View>

      {/* Tabs */}
      <View style={[styles.tabRow, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'memes' && styles.tabBtnActive]}
          onPress={() => setActiveTab('memes')}
        >
          <Text style={[styles.tabText, activeTab === 'memes' && styles.tabTextActive]}>
            😂 Memes ({memes.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'anonymous' && styles.tabBtnActive]}
          onPress={() => setActiveTab('anonymous')}
        >
          <Text style={[styles.tabText, activeTab === 'anonymous' && styles.tabTextActive]}>
            🕵️ Anonymous ({anonMessages.filter(m => !m.is_read).length} new)
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'memes' ? (
        <FlatList
          data={memes}
          keyExtractor={(i) => i.id}
          renderItem={renderMeme}
          contentContainerStyle={{ padding: 15 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <Text style={[styles.emptyText, { color: theme.subText }]}>
              No memes yet. Tap "+ Post" to share the first one! 😂
            </Text>
          }
        />
      ) : (
        <FlatList
          data={anonMessages}
          keyExtractor={(i) => i.id}
          renderItem={renderAnon}
          contentContainerStyle={{ padding: 15 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <Text style={[styles.emptyText, { color: theme.subText }]}>
              No anonymous messages yet.{'\n'}Enable anonymous messages in your profile so others can reach you. 🕵️
            </Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 15, borderBottomWidth: 1, paddingTop: Platform.OS === 'android' ? 40 : 15,
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  addBtnText: { fontSize: 14, color: '#8b5cf6', fontWeight: 'bold' },

  tabRow: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1 },
  tabBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10, marginHorizontal: 4, backgroundColor: '#f1f5f9' },
  tabBtnActive: { backgroundColor: '#ede9fe' },
  tabText: { fontSize: 13, fontWeight: 'bold', color: '#64748b' },
  tabTextActive: { color: '#6d28d9' },

  card: { padding: 12, borderRadius: 14, borderWidth: 1, marginBottom: 12 },
  authorRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  avatarSmall: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#8b5cf6', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  avatarImg: { width: 32, height: 32, borderRadius: 16 },
  avatarTxt: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  authorName: { fontSize: 14, fontWeight: 'bold' },
  badgeInline: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, marginTop: 2 },
  badgeInlineText: { fontSize: 10, fontWeight: 'bold' },
  memeImg: { width: '100%', aspectRatio: 1, borderRadius: 12, backgroundColor: '#e2e8f0', marginBottom: 10 },
  caption: { fontSize: 14, lineHeight: 20, marginBottom: 8 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  likeBtn: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 10, backgroundColor: '#f1f5f9' },
  likeCount: { marginLeft: 6, fontSize: 13, fontWeight: 'bold' },
  hint: { fontSize: 10, fontStyle: 'italic' },

  anonText: { fontSize: 15, lineHeight: 22 },
  emptyText: { textAlign: 'center', fontSize: 14, marginTop: 60, lineHeight: 22 },
});