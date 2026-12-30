import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, TextInput,
  ActivityIndicator, Alert, Platform, KeyboardAvoidingView, Image, Animated
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';
import { useSettings } from '../lib/SettingsContext';
import { usePressAnimation } from '../lib/AnimatedCard';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

const SENDER_FIELDS = `id, full_name, username, avatar_url, role, account_type, academic_badge, is_admin, is_super_admin, admission_year, degree_duration_years, semester_duration_months`;

function StudyMessageBubble({ item, isMine, onLongPress }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [opacity, translateY]);

  const s = item.sender || {};
  const badge = calculateAcademicStatus(s);
  const displayName = s.full_name || s.username || 'User';
  const firstLetter = displayName.charAt(0).toUpperCase();

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      <TouchableOpacity
        activeOpacity={0.85}
        onLongPress={onLongPress}
        style={[styles.msgRow, isMine && { flexDirection: 'row-reverse' }]}
      >
        {!isMine && (
          <View style={styles.avatarWrap}>
            {s.avatar_url ? (
              <Image source={{ uri: s.avatar_url }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatarFallback}><Text style={styles.avatarText}>{firstLetter}</Text></View>
            )}
          </View>
        )}
        <View style={[styles.msgBubble, isMine ? styles.msgMine : styles.msgTheirs]}>
          {!isMine && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginBottom: 4 }}>
              <Text style={[styles.senderName, { color: '#1e293b' }]}>{displayName}</Text>
              {s.is_super_admin && <View style={styles.tagAdmin}><Text style={styles.tagAdminText}>👑</Text></View>}
              {!s.is_super_admin && s.is_admin && <View style={styles.tagMod}><Text style={styles.tagModText}>🛡️</Text></View>}
              <View style={[styles.tagBadge, { backgroundColor: badge.badgeBg }]}>
                <Text style={[styles.tagBadgeText, { color: badge.badgeColor }]}>{badge.badgeLabel}</Text>
              </View>
            </View>
          )}
          <Text style={[styles.msgText, isMine ? { color: '#fff' } : { color: '#1e293b' }]}>{item.content}</Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

export default function StudyRoomChatScreen({ route, navigation }) {
  const { roomId, roomName } = route.params;
  const { theme } = useSettings();

  const [loading, setLoading] = useState(true);
  const [room, setRoom] = useState(null);
  const [myMembership, setMyMembership] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMsg, setNewMsg] = useState('');
  const [currentUserId, setCurrentUserId] = useState(null);
  const [memberCount, setMemberCount] = useState(0);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  const flatListRef = useRef(null);
  const profileCacheRef = useRef({});
  const currentUserProfileRef = useRef(null);
  const channelRef = useRef(null);

  const backPress = usePressAnimation(0.92);
  const membersPress = usePressAnimation(0.92);
  const sendPress = usePressAnimation(0.93);
  const joinPress = usePressAnimation(0.95);
  const cancelRequestPress = usePressAnimation(0.92);
  const leavePress = usePressAnimation(0.93);
  const deleteRoomPress = usePressAnimation(0.93);

  useFocusEffect(useCallback(() => { init(); return () => cleanup(); }, []));

  function cleanup() {
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
  }

  async function markRead() {
    try {
      await supabase.rpc('mark_study_room_read', { p_room_id: roomId });
    } catch (e) {
      console.log('markRead error:', e.message);
    }
  }

  async function init() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);

      // Fetch own profile once (used for optimistic messages)
      const { data: ownProfile } = await supabase
        .from('profiles')
        .select(SENDER_FIELDS)
        .eq('id', user.id)
        .single();
      currentUserProfileRef.current = ownProfile || null;
      if (ownProfile) profileCacheRef.current[user.id] = ownProfile;
      setIsSuperAdmin(!!ownProfile?.is_super_admin);

      const { data: roomData } = await supabase.from('study_rooms').select('*').eq('id', roomId).maybeSingle();
      if (!roomData) { Alert.alert('Room not found'); navigation.goBack(); return; }
      setRoom(roomData);

      const { data: mine } = await supabase
        .from('study_room_members')
        .select('id, role, status')
        .eq('room_id', roomId)
        .eq('user_id', user.id)
        .maybeSingle();
      setMyMembership(mine || null);

      const { count } = await supabase
        .from('study_room_members')
        .select('id', { count: 'exact', head: true })
        .eq('room_id', roomId)
        .eq('status', 'approved');
      setMemberCount(count || 0);

      if (mine?.status === 'approved') {
        await markRead();

        const { data: members } = await supabase
          .from('study_room_members')
          .select(`user_id, user:user_id (${SENDER_FIELDS})`)
          .eq('room_id', roomId)
          .eq('status', 'approved');
        (members || []).forEach(m => {
          if (m.user) profileCacheRef.current[m.user_id] = m.user;
        });

        const { data: msgs } = await supabase
          .from('study_room_messages')
          .select(`*, sender:sender_id (${SENDER_FIELDS})`)
          .eq('room_id', roomId)
          .order('created_at', { ascending: true })
          .limit(200);
        setMessages(msgs || []);

        const channel = supabase
          .channel(`study_room_${roomId}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'study_room_messages', filter: `room_id=eq.${roomId}` }, async (payload) => {
            const nm = payload.new;
            let sender = profileCacheRef.current[nm.sender_id];
            if (!sender) {
              const { data: p } = await supabase.from('profiles').select(SENDER_FIELDS).eq('id', nm.sender_id).single();
              if (p) { profileCacheRef.current[nm.sender_id] = p; sender = p; }
            }
            setMessages(prev => {
              if (prev.some(m => m.id === nm.id || m._realId === nm.id)) return prev;
              if (nm.sender_id === user.id) {
                const optIdx = prev.findIndex(
                  m => m._optimistic && !m._realId && m.sender_id === nm.sender_id && m.content === nm.content
                );
                if (optIdx !== -1) {
                  const next = [...prev];
                  next[optIdx] = {
                    ...next[optIdx],
                    _realId: nm.id,
                    _optimistic: false,
                    created_at: nm.created_at,
                    sender: sender || next[optIdx].sender,
                  };
                  return next;
                }
              }
              return [...prev, { ...nm, sender }];
            });
            requestAnimationFrame(() => flatListRef.current?.scrollToEnd({ animated: true }));
            markRead();
          })
          .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'study_room_messages', filter: `room_id=eq.${roomId}` }, (payload) => {
            setMessages(prev => prev.filter(m => m.id !== payload.old.id && m._realId !== payload.old.id));
          })
          .subscribe();
        channelRef.current = channel;

        setTimeout(() => flatListRef.current?.scrollToEnd({ animated: false }), 300);
      }
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  }

  async function requestJoin() {
    try {
      const { error } = await supabase.rpc('request_join_study_room', { p_room_id: roomId });
      if (error) throw error;
      Alert.alert('Request Sent ✅', 'Your join request has been sent to the room owner.');
      setMyMembership({ status: 'pending', role: 'member' });
      init();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  async function cancelMyRequest() {
    Alert.alert('Cancel Request', 'Remove your pending join request?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel', style: 'destructive',
        onPress: async () => {
          try {
            const { error } = await supabase.rpc('cancel_study_room_request', { p_room_id: roomId });
            if (error) throw error;
            Alert.alert('Cancelled', 'Your request has been cancelled.');
            init();
          } catch (e) {
            Alert.alert('Error', e.message);
          }
        }
      }
    ]);
  }

  // ⚡ INSTANT OPTIMISTIC SEND — 0ms UI update
  async function handleSend() {
    const text = newMsg.trim();
    if (!text || !currentUserId) return;
    if (text.length > 2000) return Alert.alert('Too Long', 'Max 2000 characters.');

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimisticMsg = {
      id: tempId,
      room_id: roomId,
      sender_id: currentUserId,
      content: text,
      created_at: new Date().toISOString(),
      sender: currentUserProfileRef.current || {},
      _optimistic: true,
    };

    setNewMsg('');
    setMessages(prev => [...prev, optimisticMsg]);
    requestAnimationFrame(() => flatListRef.current?.scrollToEnd({ animated: true }));

    try {
      const { data: realMsg, error } = await supabase
        .from('study_room_messages')
        .insert({
          room_id: roomId,
          sender_id: currentUserId,
          content: text,
        })
        .select(`*, sender:sender_id (${SENDER_FIELDS})`)
        .single();

      if (error) throw error;

      setMessages(prev => prev.map(m => m.id === tempId ? {
        ...m,
        _realId: realMsg.id,
        _optimistic: false,
        created_at: realMsg.created_at,
        sender: realMsg.sender || m.sender,
      } : m));

      markRead();
    } catch (e) {
      setMessages(prev => prev.filter(m => m.id !== tempId));
      setNewMsg(text);
      Alert.alert('Error', e.message || 'Failed to send message');
    }
  }

  function handleLongPress(msg) {
    const isOwner = room?.owner_id === currentUserId;
    const isMine = msg.sender_id === currentUserId;
    if (!isOwner && !isSuperAdmin && !isMine) return;
    if (msg._optimistic && !msg._realId) {
      Alert.alert('Sending...', 'Please wait a moment.');
      return;
    }
    const targetId = msg._realId || msg.id;

    Alert.alert('Message Options', 'Choose an action', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: '🗑️ Delete Message',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('study_room_messages').delete().eq('id', targetId);
          if (error) Alert.alert('Error', error.message);
          else setMessages(prev => prev.filter(m => m.id !== msg.id && m._realId !== targetId));
        },
      },
    ]);
  }

  async function handleLeave() {
    Alert.alert('Leave Room', 'Leave this study room?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave', style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.rpc('leave_study_room', { p_room_id: roomId });
          if (error) Alert.alert('Error', error.message);
          else navigation.goBack();
        }
      }
    ]);
  }

  async function handleDeleteRoom() {
    Alert.alert('Delete Room', 'This will permanently delete the room and all messages.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.rpc('delete_study_room', { p_room_id: roomId });
          if (error) Alert.alert('Error', error.message);
          else navigation.goBack();
        }
      }
    ]);
  }

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      </SafeAreaView>
    );
  }

  const isOwner = room?.owner_id === currentUserId;
  const isApproved = myMembership?.status === 'approved';

  if (!isApproved) {
    const isPending = myMembership?.status === 'pending';
    const isFull = (memberCount || 0) >= (room?.max_members || 50);

    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
          <AnimatedTouchable
            onPress={() => navigation.goBack()}
            onPressIn={backPress.onPressIn}
            onPressOut={backPress.onPressOut}
            style={[styles.backBtn, { transform: [{ scale: backPress.scale }] }]}
            activeOpacity={0.9}
          >
            <Text style={styles.backBtnText}>← Back</Text>
          </AnimatedTouchable>
          <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>{roomName}</Text>
          <View style={{ width: 50 }} />
        </View>

        <View style={{ flex: 1, padding: 25, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 50, marginBottom: 15 }}>{isPending ? '⏳' : '🔒'}</Text>
          <Text style={{ fontSize: 20, fontWeight: 'bold', color: theme.text, marginBottom: 8, textAlign: 'center' }}>
            {isPending ? 'Request Pending' : 'Join this Study Room'}
          </Text>
          <Text style={{ fontSize: 14, color: theme.subText, textAlign: 'center', lineHeight: 21, marginBottom: 20 }}>
            {isPending
              ? 'Your request has been sent. The room owner will approve it soon.'
              : 'Messages are only visible to approved members. Send a request to the room owner.'}
          </Text>

          {!isPending && (
            <AnimatedTouchable
              style={[styles.joinBtn, isFull && { backgroundColor: '#94a3b8' }, { transform: [{ scale: joinPress.scale }] }]}
              onPress={requestJoin}
              onPressIn={joinPress.onPressIn}
              onPressOut={joinPress.onPressOut}
              activeOpacity={0.9}
              disabled={isFull}
            >
              <Text style={styles.joinBtnText}>{isFull ? 'Room Full' : '✉️ Request to Join'}</Text>
            </AnimatedTouchable>
          )}

          {isPending && (
            <AnimatedTouchable
              onPress={cancelMyRequest}
              onPressIn={cancelRequestPress.onPressIn}
              onPressOut={cancelRequestPress.onPressOut}
              style={{ marginTop: 10, padding: 10, transform: [{ scale: cancelRequestPress.scale }] }}
              activeOpacity={0.9}
            >
              <Text style={{ color: '#dc2626', fontWeight: 'bold' }}>Cancel Request</Text>
            </AnimatedTouchable>
          )}

          {isFull && !isPending && (
            <Text style={{ color: '#dc2626', fontSize: 12, marginTop: 10 }}>This room has reached its maximum capacity.</Text>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const renderMessage = ({ item }) => {
    const isMine = item.sender_id === currentUserId;
    return (
      <StudyMessageBubble
        item={item}
        isMine={isMine}
        onLongPress={() => handleLongPress(item)}
      />
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <AnimatedTouchable
          onPress={() => navigation.goBack()}
          onPressIn={backPress.onPressIn}
          onPressOut={backPress.onPressOut}
          style={[styles.backBtn, { transform: [{ scale: backPress.scale }] }]}
          activeOpacity={0.9}
        >
          <Text style={styles.backBtnText}>← Back</Text>
        </AnimatedTouchable>
        <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>{roomName}</Text>
        <AnimatedTouchable
          onPress={() => navigation.navigate('StudyRoomMembers', { roomId, roomName, isOwner, isSuperAdmin })}
          onPressIn={membersPress.onPressIn}
          onPressOut={membersPress.onPressOut}
          style={{ transform: [{ scale: membersPress.scale }] }}
          activeOpacity={0.9}
        >
          <Text style={styles.membersBtnText}>👥 {memberCount}</Text>
        </AnimatedTouchable>
      </View>

      {room && (
        <View style={styles.subHeader}>
          <Text style={styles.subHeaderText}>
            {room.course_code ? `📘 ${room.course_code} • ` : ''}
            {room.department ? `📚 ${room.department} • ` : ''}
            Capacity {memberCount}/{room.max_members}
          </Text>
        </View>
      )}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          contentContainerStyle={{ padding: 12 }}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          onLayout={() => flatListRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: theme.subText, marginTop: 40 }}>
              No messages yet. Say hi to the group! 👋
            </Text>
          }
        />

        <View style={[styles.inputRow, { backgroundColor: theme.headerBg, borderTopColor: theme.border }]}>
          <TextInput
            style={[styles.input, { backgroundColor: theme.inputBg, color: theme.text }]}
            placeholder="Type a message..."
            placeholderTextColor="#94a3b8"
            value={newMsg}
            onChangeText={setNewMsg}
            multiline
          />
          <AnimatedTouchable
            style={[styles.sendBtn, { transform: [{ scale: sendPress.scale }] }]}
            onPress={handleSend}
            onPressIn={sendPress.onPressIn}
            onPressOut={sendPress.onPressOut}
            activeOpacity={0.9}
          >
            <Text style={styles.sendBtnText}>Send</Text>
          </AnimatedTouchable>
        </View>
      </KeyboardAvoidingView>

      <View style={[styles.roomActions, { backgroundColor: theme.headerBg, borderTopColor: theme.border }]}>
        {isOwner || isSuperAdmin ? (
          <AnimatedTouchable
            style={[styles.deleteRoomBtn, { transform: [{ scale: deleteRoomPress.scale }] }]}
            onPress={handleDeleteRoom}
            onPressIn={deleteRoomPress.onPressIn}
            onPressOut={deleteRoomPress.onPressOut}
            activeOpacity={0.9}
          >
            <Text style={styles.deleteRoomBtnText}>🗑️ Delete Room</Text>
          </AnimatedTouchable>
        ) : (
          <AnimatedTouchable
            style={[styles.leaveBtn, { transform: [{ scale: leavePress.scale }] }]}
            onPress={handleLeave}
            onPressIn={leavePress.onPressIn}
            onPressOut={leavePress.onPressOut}
            activeOpacity={0.9}
          >
            <Text style={styles.leaveBtnText}>🚪 Leave Room</Text>
          </AnimatedTouchable>
        )}
      </View>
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
  headerTitle: { fontSize: 16, fontWeight: 'bold', flex: 1, textAlign: 'center', marginHorizontal: 8 },
  membersBtnText: { fontSize: 14, fontWeight: 'bold', color: '#8b5cf6' },
  subHeader: { backgroundColor: '#ede9fe', paddingVertical: 6, paddingHorizontal: 15 },
  subHeaderText: { fontSize: 11, color: '#5b21b6', fontWeight: '600' },

  joinBtn: { backgroundColor: '#8b5cf6', paddingVertical: 14, paddingHorizontal: 30, borderRadius: 12, marginTop: 10 },
  joinBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },

  msgRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 8 },
  avatarWrap: { marginRight: 8 },
  avatarImg: { width: 32, height: 32, borderRadius: 16 },
  avatarFallback: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#8b5cf6', justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  msgBubble: { padding: 10, borderRadius: 14, maxWidth: '78%' },
  msgMine: { backgroundColor: '#8b5cf6', borderBottomRightRadius: 4 },
  msgTheirs: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderBottomLeftRadius: 4 },
  senderName: { fontSize: 12, fontWeight: 'bold', marginRight: 4 },
  tagAdmin: { backgroundColor: '#ede9fe', paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4, marginRight: 3 },
  tagAdminText: { fontSize: 9, color: '#6d28d9' },
  tagMod: { backgroundColor: '#e0f2fe', paddingHorizontal: 4, paddingVertical: 1, borderRadius: 4, marginRight: 3 },
  tagModText: { fontSize: 9, color: '#0369a1' },
  tagBadge: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 6 },
  tagBadgeText: { fontSize: 9, fontWeight: 'bold' },
  msgText: { fontSize: 14, lineHeight: 20 },

  inputRow: { flexDirection: 'row', padding: 10, borderTopWidth: 1, alignItems: 'center' },
  input: { flex: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, maxHeight: 100, fontSize: 14 },
  sendBtn: { backgroundColor: '#8b5cf6', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20, marginLeft: 8 },
  sendBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },

  roomActions: { padding: 10, borderTopWidth: 1, alignItems: 'center' },
  leaveBtn: { backgroundColor: '#fee2e2', paddingVertical: 8, paddingHorizontal: 20, borderRadius: 10 },
  leaveBtnText: { color: '#dc2626', fontWeight: 'bold', fontSize: 13 },
  deleteRoomBtn: { backgroundColor: '#dc2626', paddingVertical: 8, paddingHorizontal: 20, borderRadius: 10 },
  deleteRoomBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
});