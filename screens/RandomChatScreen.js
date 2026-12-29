import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, TextInput,
  ActivityIndicator, Alert, Platform, KeyboardAvoidingView, Image, Modal, ScrollView
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';
import { useSettings } from '../lib/SettingsContext';

const WAIT_TIMEOUT_SEC = 300;
const MESSAGE_POLL_MS = 1500; // ⚡ Poll fallback interval (Realtime ফাঁক পূরণে)

export default function RandomChatScreen({ navigation }) {
  const { theme } = useSettings();
  const [phase, setPhase] = useState('loading'); // loading | intro | waiting | chat
  const [matchId, setMatchId] = useState(null);
  const [matchState, setMatchState] = useState(null);
  const [messages, setMessages] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [newMsg, setNewMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [signedUrls, setSignedUrls] = useState({});
  const [menuVisible, setMenuVisible] = useState(false);
  const [reportVisible, setReportVisible] = useState(false);
  const [reportReason, setReportReason] = useState('harassment');
  const [reportDetails, setReportDetails] = useState('');
  const [waitingSeconds, setWaitingSeconds] = useState(0);

  const flatListRef = useRef(null);
  const queueChannelRef = useRef(null);
  const matchChannelRef = useRef(null);
  const pollRef = useRef(null);
  const statePollRef = useRef(null);
  const msgPollRef = useRef(null); // ⚡ message poll fallback
  const signedCacheRef = useRef({});
  const waitTimerRef = useRef(null);
  const currentUserIdRef = useRef(null); // ⚡ stale closure প্রতিরোধে

  useFocusEffect(useCallback(() => { init(); return () => cleanupAll(); }, []));

  function cleanupAll() { cleanupQueue(); cleanupMatch(); }

  function cleanupQueue() {
    if (queueChannelRef.current) { supabase.removeChannel(queueChannelRef.current); queueChannelRef.current = null; }
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    if (waitTimerRef.current) { clearInterval(waitTimerRef.current); waitTimerRef.current = null; }
  }

  function cleanupMatch() {
    if (matchChannelRef.current) { supabase.removeChannel(matchChannelRef.current); matchChannelRef.current = null; }
    if (statePollRef.current) { clearInterval(statePollRef.current); statePollRef.current = null; }
    if (msgPollRef.current) { clearInterval(msgPollRef.current); msgPollRef.current = null; } // ⚡
  }

  async function init() {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigation.goBack(); return; }
      currentUserIdRef.current = user.id;
      setCurrentUserId(user.id);
      supabase.rpc('cleanup_random_matches').then(() => {}).catch(() => {});
      const { data: activeId } = await supabase.rpc('get_my_active_random_match');
      if (activeId) goToChat(activeId);
      else setPhase('intro');
    } catch (e) { setPhase('intro'); }
  }

  // ---------- Queue ----------
  async function handleStart() {
    setPhase('waiting');
    setWaitingSeconds(0);
    try {
      const { data, error } = await supabase.rpc('join_random_queue');
      if (error) throw error;
      if (data?.status === 'matched' && data.match_id) { goToChat(data.match_id); return; }
      subscribeQueue();
    } catch (e) { Alert.alert('Error', e.message); setPhase('intro'); }
  }

  function subscribeQueue() {
    cleanupQueue();
    queueChannelRef.current = supabase
      .channel(`random_queue_${currentUserIdRef.current}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'random_queue', filter: `user_id=eq.${currentUserIdRef.current}` }, (payload) => {
        const row = payload.new;
        if (row && row.status === 'matched' && row.match_id) {
          cleanupQueue();
          goToChat(row.match_id);
        }
      })
      .subscribe();

    pollRef.current = setInterval(async () => {
      try {
        const { data } = await supabase.from('random_queue').select('status, match_id').eq('user_id', currentUserIdRef.current).maybeSingle();
        if (data && data.status === 'matched' && data.match_id) {
          cleanupQueue();
          goToChat(data.match_id);
        } else if (!data) {
          cleanupQueue();
          setPhase('intro');
          Alert.alert('Search timed out', 'Please tap Start again.');
        }
      } catch (e) {}
    }, 3000);

    waitTimerRef.current = setInterval(() => {
      setWaitingSeconds((s) => {
        const next = s + 1;
        if (next >= WAIT_TIMEOUT_SEC) {
          cleanupQueue();
          supabase.rpc('leave_random_queue').catch(() => {});
          setPhase('intro');
          Alert.alert('No partner found', 'No one is available right now. Please try again later.');
        }
        return next;
      });
    }, 1000);
  }

  async function cancelQueue() {
    try { cleanupQueue(); await supabase.rpc('leave_random_queue'); } catch (e) {}
    setPhase('intro');
  }

  // ---------- Chat ----------
  async function goToChat(id) {
    setMatchId(id);
    setPhase('chat');
    setMatchState(null);
    setMessages([]);
    signedCacheRef.current = {};
    setSignedUrls({});
    await refreshMatchState(id);
    await loadMessages(id);
    subscribeMatch(id);
    // ⚡ statePollRef এখন শুধু subscribeMatch-এ সেট হবে (duplicate interval বাগ ঠিক করা হলো)
  }

  async function refreshMatchState(id) {
    try {
      const { data, error } = await supabase.rpc('get_random_match_state', { p_match_id: id });
      if (error) throw error;
      setMatchState(data);
    } catch (e) { console.log('state error:', e.message); }
  }

  async function loadMessages(id) {
    try {
      const { data, error } = await supabase
        .from('random_messages')
        .select('*')
        .eq('match_id', id)
        .order('created_at', { ascending: true })
        .limit(200);
      if (error) throw error;
      setMessages(data || []);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: false }), 300);
    } catch (e) { console.log('messages error:', e.message); }
  }

  // ⚡ Incoming real message merge + optimistic reconciliation
  function mergeIncoming(prev, incoming) {
    if (prev.some((m) => m.id === incoming.id)) return prev;
    let next = [...prev];
    // যদি নিজের পাঠানো optimistic message-এর সাথে মিলে, সেটি সরিয়ে আসলটি বসাই
    if (incoming.sender_id === currentUserIdRef.current) {
      const optIdx = next.findIndex(
        (m) =>
          m._optimistic &&
          m.sender_id === incoming.sender_id &&
          m.message_type === incoming.message_type &&
          (incoming.message_type !== 'text' || m.content === incoming.content)
      );
      if (optIdx !== -1) next.splice(optIdx, 1);
    }
    next.push(incoming);
    return next;
  }

  // ⚡ Lightweight poll: শুধু নতুন আসল মেসেজ এনে merge করে (real-time ফাঁক পূরণ)
  async function syncLatestMessages(id) {
    try {
      const { data, error } = await supabase
        .from('random_messages')
        .select('*')
        .eq('match_id', id)
        .order('created_at', { ascending: false })
        .limit(30);
      if (error || !data || data.length === 0) return;

      const latestAsc = [...data].reverse();

      setMessages((prev) => {
        const prevRealIds = new Set(prev.filter((m) => !m._optimistic).map((m) => m.id));
        const newReals = latestAsc.filter((nm) => !prevRealIds.has(nm.id));
        if (newReals.length === 0) return prev;

        let next = prev;
        for (const nm of newReals) {
          next = mergeIncoming(next, nm);
        }
        // আসলগুলো created_at অনুযায়ী sort, optimistic শেষে
        const opt = next.filter((m) => m._optimistic);
        const real = next
          .filter((m) => !m._optimistic)
          .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
        return [...real, ...opt];
      });
    } catch (e) {}
  }

  function subscribeMatch(id) {
    cleanupMatch();
    matchChannelRef.current = supabase
      .channel(`random_match_${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'random_messages', filter: `match_id=eq.${id}` }, (payload) => {
        const nm = payload.new;
        setMessages((prev) => mergeIncoming(prev, nm));
        setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'random_matches', filter: `id=eq.${id}` }, () => {
        refreshMatchState(id);
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'random_matches', filter: `id=eq.${id}` }, () => {
        cleanupMatch();
        setMatchId(null); setMessages([]); setMatchState(null);
        setPhase('intro');
        Alert.alert('Chat deleted', 'This chat has been permanently deleted.');
      })
      .subscribe();

    // ⚡ Match state poll (আগের মতো 45s)
    statePollRef.current = setInterval(() => refreshMatchState(id), 45000);

    // ⚡ Message poll fallback (Realtime দেরি/মিস হলে ১.৫ সেকেন্ডে নতুন মেসেজ আসবে)
    msgPollRef.current = setInterval(() => syncLatestMessages(id), MESSAGE_POLL_MS);
  }

  // Signed URLs for images (⚡ optimized: শুধু নতুন image message-এর জন্য কল)
  useEffect(() => {
    const pendingImgs = messages.filter(
      (m) => m.message_type === 'image' && m.image_path && !signedCacheRef.current[m.image_path]
    );
    if (pendingImgs.length === 0) return;

    (async () => {
      for (const m of pendingImgs) {
        if (signedCacheRef.current[m.image_path]) continue;
        try {
          const { data } = await supabase.storage.from('random-chat').createSignedUrl(m.image_path, 60 * 60);
          if (data?.signedUrl) {
            signedCacheRef.current[m.image_path] = data.signedUrl;
            setSignedUrls((prev) => ({ ...prev, [m.image_path]: data.signedUrl }));
          }
        } catch (e) {}
      }
    })();
  }, [messages]);

  const myTextCount = messages.filter(
    (m) => m.message_type === 'text' && m.sender_id === currentUserId && !m._failed
  ).length;
  const ended = matchState?.status === 'ended';

  async function handleSend() {
    if (!newMsg.trim() || !matchId || ended) return;
    if (newMsg.length > 2000) return Alert.alert('Too Long', 'Max 2000 characters');
    const text = newMsg.trim();

    // ⚡ OPTIMISTIC UI: সাথে সাথে নিজের মেসেজ UI-তে দেখাই
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimisticMsg = {
      id: tempId,
      match_id: matchId,
      sender_id: currentUserIdRef.current || currentUserId,
      content: text,
      message_type: 'text',
      created_at: new Date().toISOString(),
      _optimistic: true,
    };

    setNewMsg('');
    setMessages((prev) => [...prev, optimisticMsg]);
    setSending(true);
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 50);

    try {
      const { error } = await supabase.rpc('send_random_message', { p_match_id: matchId, p_content: text });
      if (error) throw error;

      // ⚡ RPC সফল হওয়ার সাথে সাথে real message টেনে optimistic-কে replace করি
      // (Realtime ইভেন্টের অপেক্ষা না করে ~instant reconciliation)
      syncLatestMessages(matchId);
    } catch (e) {
      // ব্যর্থ হলে optimistic মেসেজ সরিয়ে ইনপুট ফিরিয়ে দিই
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      Alert.alert('Error', e.message);
      setNewMsg(text);
      refreshMatchState(matchId);
    } finally {
      setSending(false);
    }
  }

  async function handlePickImage() {
    if (myTextCount < 3) {
      return Alert.alert('Send 3 text messages first', 'To keep everyone safe, images unlock after you send at least 3 text messages.');
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('Permission Required', 'Gallery access needed.');
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: true, quality: 0.5, base64: true,
    });
    if (result.canceled) return;
    const base64 = result.assets[0].base64;
    if (!base64) return;
    setUploading(true);
    let uploadedPath = null;
    try {
      const path = `${matchId}/${Date.now()}.jpeg`;
      const { error: upErr } = await supabase.storage.from('random-chat').upload(path, decode(base64), { contentType: 'image/jpeg' });
      if (upErr) throw upErr;
      uploadedPath = path;
      const { error: rpcErr } = await supabase.rpc('send_random_image_message', { p_match_id: matchId, p_image_path: path });
      if (rpcErr) throw rpcErr;
      // ⚡ ইমেজ মেসেজও দ্রুত দেখাতে সাথে সাথে sync
      syncLatestMessages(matchId);
    } catch (e) {
      if (uploadedPath) { try { await supabase.storage.from('random-chat').remove([uploadedPath]); } catch (_) {} }
      Alert.alert('Image Error', e.message);
    } finally { setUploading(false); }
  }

  // ---------- Actions ----------
  async function handleReveal() {
    setMenuVisible(false);
    try {
      const { error } = await supabase.rpc('request_reveal', { p_match_id: matchId });
      if (error) throw error;
      refreshMatchState(matchId);
    } catch (e) { Alert.alert('Error', e.message); }
  }

  function handleSkip() {
    setMenuVisible(false);
    Alert.alert('Skip', 'End this chat and find a new partner?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Skip', style: 'destructive', onPress: async () => {
        try {
          await supabase.rpc('end_random_match', { p_match_id: matchId, p_reason: 'skip' });
          cleanupMatch(); setMatchId(null); setMessages([]); setMatchState(null); setPhase('intro');
        } catch (e) { Alert.alert('Error', e.message); }
      }}
    ]);
  }

  function handleBlock() {
    setMenuVisible(false);
    Alert.alert('Block User', 'Block this stranger? You will never be matched with them again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: async () => {
        try {
          await supabase.rpc('block_random_user', { p_match_id: matchId });
          cleanupMatch(); setMatchId(null); setMessages([]); setMatchState(null); setPhase('intro');
        } catch (e) { Alert.alert('Error', e.message); }
      }}
    ]);
  }

  function handleReportOpen() {
    setMenuVisible(false);
    setReportDetails('');
    setReportReason('harassment');
    setReportVisible(true);
  }

  async function submitReport() {
    if (reportDetails.trim().length < 10) return Alert.alert('Details Required', 'Describe what happened (min 10 chars).');
    try {
      const { error } = await supabase.rpc('report_random_user', {
        p_match_id: matchId, p_reason: reportReason, p_details: reportDetails.trim(),
      });
      if (error) throw error;
      setReportVisible(false);
      Alert.alert('Reported ✅', 'Thanks! We will review this chat.');
      cleanupMatch(); setMatchId(null); setMessages([]); setMatchState(null); setPhase('intro');
    } catch (e) { Alert.alert('Error', e.message); }
  }

  // ---------- Render helpers ----------
  const revealed = !!matchState?.revealed;
  const otherRequested = !!matchState?.other_reveal_request;
  const myRequested = !!matchState?.my_reveal_request;
  const other = matchState?.other_profile;
  const otherBadge = other ? calculateAcademicStatus(other) : null;

  const headerTitle = revealed && other
    ? (other.full_name || other.username || 'Stranger')
    : '🎭 Stranger';

  const renderItem = ({ item }) => {
    const isMine = item.sender_id === currentUserId;
    if (item.message_type === 'image') {
      const url = signedUrls[item.image_path];
      return (
        <View style={[styles.msgRow, isMine && { flexDirection: 'row-reverse' }]}>
          <View style={[styles.imgBubble, isMine ? styles.msgMine : styles.msgTheirs]}>
            {url ? (
              <Image source={{ uri: url }} style={styles.chatImg} resizeMode="cover" />
            ) : (
              <View style={styles.imgPlaceholder}><ActivityIndicator color="#8b5cf6" /></View>
            )}
          </View>
        </View>
      );
    }
    return (
      <View style={[styles.msgRow, isMine && { flexDirection: 'row-reverse' }, item._optimistic && { opacity: 0.65 }]}>
        <View style={[styles.msgBubble, isMine ? styles.msgMine : styles.msgTheirs]}>
          <Text style={[styles.msgText, isMine && { color: '#fff' }]}>{item.content}</Text>
        </View>
      </View>
    );
  };

  // ---------- Screens ----------
  if (phase === 'loading') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      </SafeAreaView>
    );
  }

  if (phase === 'intro') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Text style={styles.backBtnText}>← Back</Text>
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.text }]}>🎲 Random Chat</Text>
          <View style={{ width: 50 }} />
        </View>

        <ScrollView contentContainerStyle={{ padding: 25, alignItems: 'center' }}>
          <Text style={{ fontSize: 60, marginBottom: 10 }}>🎭</Text>
          <Text style={{ fontSize: 22, fontWeight: 'bold', color: theme.text, textAlign: 'center' }}>
            Chat with a Random Stranger
          </Text>
          <Text style={{ fontSize: 14, color: theme.subText, textAlign: 'center', marginTop: 8, lineHeight: 21 }}>
            You'll be matched with any student across any university.{"\n"}Your identity stays completely hidden unless both of you agree to reveal.
          </Text>

          <View style={[styles.rulesBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.rulesTitle, { color: theme.text }]}>🛡️ Safety Rules</Text>
            <Text style={[styles.rulesText, { color: theme.subText }]}>
              • You appear as "Stranger" — no name, badge or university is shown.{"\n"}
              • Identity is revealed only if both tap "Reveal".{"\n"}
              • You must send 3 text messages before images unlock.{"\n"}
              • Inactive chats auto-end after 30 minutes.{"\n"}
              • All chats & images are permanently deleted 24 hours after ending.{"\n"}
              • Use Skip, Block or Report anytime from the menu.
            </Text>
          </View>

          <TouchableOpacity style={styles.startBtn} onPress={handleStart}>
            <Text style={styles.startBtnText}>🎲 Start Random Chat</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (phase === 'waiting') {
    const mins = Math.floor(waitingSeconds / 60);
    const secs = waitingSeconds % 60;
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
          <TouchableOpacity onPress={cancelQueue} style={styles.backBtn}>
            <Text style={styles.backBtnText}>← Cancel</Text>
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Searching...</Text>
          <View style={{ width: 60 }} />
        </View>

        <View style={styles.waitingBox}>
          <ActivityIndicator size="large" color="#8b5cf6" />
          <Text style={{ fontSize: 18, fontWeight: 'bold', color: theme.text, marginTop: 20 }}>
            Finding a stranger...
          </Text>
          <Text style={{ fontSize: 13, color: theme.subText, marginTop: 6, textAlign: 'center' }}>
            You'll be connected as soon as someone else joins.
          </Text>
          <Text style={{ fontSize: 15, color: theme.subText, marginTop: 15, fontWeight: 'bold' }}>
            {mins}:{secs < 10 ? '0' : ''}{secs}
          </Text>
          <TouchableOpacity style={styles.cancelBtn} onPress={cancelQueue}>
            <Text style={styles.cancelBtnText}>Cancel Search</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ---------- CHAT ----------
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>{headerTitle}</Text>
          {revealed && other?.university_name ? (
            <Text style={{ fontSize: 11, color: theme.subText }}>
              🏛️ {other.university_name} {otherBadge ? `• ${otherBadge.badgeLabel}` : ''}
            </Text>
          ) : (
            <Text style={{ fontSize: 11, color: theme.subText }}>Anonymous</Text>
          )}
        </View>
        <TouchableOpacity onPress={() => setMenuVisible(true)} style={styles.menuBtn}>
          <Text style={{ fontSize: 22, color: '#8b5cf6', fontWeight: 'bold' }}>⋮</Text>
        </TouchableOpacity>
      </View>

      {/* Reveal banner */}
      {!revealed && otherRequested && !ended && (
        <View style={styles.revealBanner}>
          <Text style={styles.revealBannerText}>🎭 Stranger wants to reveal identity</Text>
          <TouchableOpacity style={styles.revealBtn} onPress={handleReveal}>
            <Text style={styles.revealBtnText}>Reveal</Text>
          </TouchableOpacity>
        </View>
      )}
      {!revealed && myRequested && !otherRequested && !ended && (
        <View style={[styles.revealBanner, { backgroundColor: '#ede9fe' }]}>
          <Text style={[styles.revealBannerText, { color: '#5b21b6' }]}>
            Waiting for stranger to reveal…
          </Text>
        </View>
      )}
      {revealed && (
        <View style={[styles.revealBanner, { backgroundColor: '#dcfce7' }]}>
          <Text style={[styles.revealBannerText, { color: '#166534' }]}>
            ✅ Identity revealed
          </Text>
        </View>
      )}

      {ended && (
        <View style={styles.endedBanner}>
          <Text style={styles.endedBannerText}>
            🔒 This chat has ended{matchState?.ended_reason ? ` (${matchState.ended_reason})` : ''}.{"\n"}
            All messages will be permanently deleted 24 hours after end.
          </Text>
          <TouchableOpacity
            style={styles.endedBtn}
            onPress={() => {
              cleanupMatch(); setMatchId(null); setMessages([]); setMatchState(null); setPhase('intro');
            }}
          >
            <Text style={styles.endedBtnText}>🎲 Find New Partner</Text>
          </TouchableOpacity>
        </View>
      )}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 12 }}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          onLayout={() => flatListRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 40 }}>
              <Text style={{ fontSize: 40 }}>👋</Text>
              <Text style={{ color: theme.subText, marginTop: 8, textAlign: 'center' }}>
                Say hi to your random stranger!{"\n"}Send 3 text messages to unlock images.
              </Text>
            </View>
          }
        />

        <View style={[styles.inputRow, { backgroundColor: theme.headerBg, borderTopColor: theme.border }]}>
          <TouchableOpacity
            style={[styles.imgBtn, (myTextCount < 3 || ended) && { opacity: 0.4 }]}
            onPress={handlePickImage}
            disabled={uploading || ended}
          >
            {uploading ? <ActivityIndicator size="small" color="#8b5cf6" /> : <Text style={{ fontSize: 22 }}>🖼️</Text>}
          </TouchableOpacity>
          <TextInput
            style={[styles.input, { backgroundColor: theme.inputBg, color: theme.text }]}
            placeholder={ended ? 'Chat ended' : 'Type a message...'}
            placeholderTextColor="#94a3b8"
            value={newMsg}
            onChangeText={setNewMsg}
            multiline
            editable={!ended}
          />
          <TouchableOpacity style={styles.sendBtn} onPress={handleSend} disabled={sending || ended}>
            <Text style={styles.sendBtnText}>{sending ? '...' : 'Send'}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Menu Modal */}
      <Modal visible={menuVisible} animationType="slide" transparent onRequestClose={() => setMenuVisible(false)}>
        <TouchableOpacity style={styles.menuOverlay} activeOpacity={1} onPressOut={() => setMenuVisible(false)}>
          <View style={[styles.menuBox, { backgroundColor: theme.card }]}>
            <Text style={[styles.menuTitle, { color: theme.text }]}>Chat Options</Text>
            {!revealed && !ended && (
              <TouchableOpacity style={styles.menuItem} onPress={handleReveal}>
                <Text style={styles.menuItemText}>🎭 Reveal Identity</Text>
              </TouchableOpacity>
            )}
            {!ended && (
              <TouchableOpacity style={styles.menuItem} onPress={handleSkip}>
                <Text style={styles.menuItemText}>⏭️ Skip Partner</Text>
              </TouchableOpacity>
            )}
            {!ended && (
              <TouchableOpacity style={styles.menuItem} onPress={handleBlock}>
                <Text style={[styles.menuItemText, { color: '#dc2626' }]}>🚫 Block User</Text>
              </TouchableOpacity>
            )}
            {!ended && (
              <TouchableOpacity style={styles.menuItem} onPress={handleReportOpen}>
                <Text style={[styles.menuItemText, { color: '#dc2626' }]}>⚠️ Report User</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={[styles.menuItem, { borderBottomWidth: 0 }]} onPress={() => setMenuVisible(false)}>
              <Text style={[styles.menuItemText, { color: '#64748b' }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Report Modal */}
      <Modal visible={reportVisible} animationType="slide" transparent onRequestClose={() => setReportVisible(false)}>
        <View style={styles.reportOverlay}>
          <View style={[styles.reportBox, { backgroundColor: theme.card }]}>
            <Text style={[styles.reportTitle, { color: theme.text }]}>Report Stranger</Text>

            <Text style={[styles.reportLabel, { color: theme.subText }]}>Reason</Text>
            <View style={styles.reasonRow}>
              {[
                { key: 'harassment', label: '😠 Harassment' },
                { key: 'ragging', label: '🚫 Ragging' },
                { key: 'abusive_content', label: '🤬 Abusive' },
                { key: 'other', label: '📌 Other' },
              ].map(r => (
                <TouchableOpacity
                  key={r.key}
                  style={[styles.reasonChip, reportReason === r.key && styles.reasonChipActive]}
                  onPress={() => setReportReason(r.key)}
                >
                  <Text style={[styles.reasonChipText, reportReason === r.key && { color: '#fff' }]}>{r.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.reportLabel, { color: theme.subText }]}>Details (min 10 chars)</Text>
            <TextInput
              style={[styles.reportInput, { backgroundColor: theme.inputBg, color: theme.text }]}
              placeholder="Describe what happened..."
              placeholderTextColor="#94a3b8"
              value={reportDetails}
              onChangeText={setReportDetails}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 }}>
              <TouchableOpacity style={styles.reportCancel} onPress={() => setReportVisible(false)}>
                <Text style={{ color: '#64748b', fontWeight: 'bold' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.reportSubmit} onPress={submitReport}>
                <Text style={{ color: '#fff', fontWeight: 'bold' }}>Submit Report</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  headerTitle: { fontSize: 16, fontWeight: 'bold' },
  menuBtn: { padding: 6 },

  rulesBox: { marginTop: 20, padding: 15, borderRadius: 14, borderWidth: 1, width: '100%' },
  rulesTitle: { fontSize: 14, fontWeight: 'bold', marginBottom: 8 },
  rulesText: { fontSize: 12, lineHeight: 20 },
  startBtn: { marginTop: 25, backgroundColor: '#8b5cf6', paddingVertical: 15, paddingHorizontal: 40, borderRadius: 14 },
  startBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },

  waitingBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  cancelBtn: { marginTop: 25, backgroundColor: '#fee2e2', paddingVertical: 10, paddingHorizontal: 25, borderRadius: 10 },
  cancelBtnText: { color: '#dc2626', fontWeight: 'bold' },

  revealBanner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#fef3c7', paddingHorizontal: 15, paddingVertical: 8,
  },
  revealBannerText: { fontSize: 12, fontWeight: 'bold', color: '#92400e', flex: 1 },
  revealBtn: { backgroundColor: '#f59e0b', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  revealBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },

  endedBanner: { backgroundColor: '#fee2e2', padding: 15, alignItems: 'center' },
  endedBannerText: { fontSize: 12, color: '#991b1b', textAlign: 'center', lineHeight: 18 },
  endedBtn: { marginTop: 10, backgroundColor: '#8b5cf6', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 10 },
  endedBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },

  msgRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 8 },
  msgBubble: { padding: 10, borderRadius: 14, maxWidth: '78%' },
  msgMine: { backgroundColor: '#8b5cf6', borderBottomRightRadius: 4 },
  msgTheirs: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderBottomLeftRadius: 4 },
  msgText: { fontSize: 14, lineHeight: 20, color: '#1e293b' },
  imgBubble: { padding: 4, borderRadius: 14 },
  chatImg: { width: 200, height: 200, borderRadius: 12 },
  imgPlaceholder: { width: 200, height: 200, borderRadius: 12, backgroundColor: '#e2e8f0', justifyContent: 'center', alignItems: 'center' },

  inputRow: { flexDirection: 'row', padding: 10, borderTopWidth: 1, alignItems: 'center' },
  imgBtn: { padding: 6, marginRight: 4 },
  input: { flex: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, maxHeight: 100, fontSize: 14 },
  sendBtn: { backgroundColor: '#8b5cf6', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20, marginLeft: 8 },
  sendBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },

  menuOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  menuBox: { padding: 20, paddingBottom: Platform.OS === 'ios' ? 40 : 25, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  menuTitle: { fontSize: 16, fontWeight: 'bold', marginBottom: 10 },
  menuItem: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  menuItemText: { fontSize: 15, fontWeight: '600', color: '#1e293b' },

  reportOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  reportBox: { width: '90%', borderRadius: 16, padding: 20 },
  reportTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 12 },
  reportLabel: { fontSize: 13, fontWeight: 'bold', marginBottom: 8, marginTop: 10 },
  reasonRow: { flexDirection: 'row', flexWrap: 'wrap' },
  reasonChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: '#f1f5f9', margin: 4 },
  reasonChipActive: { backgroundColor: '#ef4444' },
  reasonChipText: { fontSize: 12, fontWeight: 'bold', color: '#475569' },
  reportInput: { borderRadius: 10, padding: 12, fontSize: 14, minHeight: 100, marginTop: 4 },
  reportCancel: { paddingVertical: 10, paddingHorizontal: 20, marginRight: 8 },
  reportSubmit: { backgroundColor: '#ef4444', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 10 },
});