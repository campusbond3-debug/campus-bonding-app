import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  SafeAreaView, 
  TextInput, 
  TouchableOpacity, 
  FlatList, 
  KeyboardAvoidingView, 
  Platform,
  Image,
  Alert,
  ActivityIndicator,
  Modal,
  Animated
} from 'react-native';
import * as ImagePicker from 'expo-image-picker'; 
import * as Clipboard from 'expo-clipboard'; 
import { decode } from 'base64-arraybuffer'; 
import { supabase } from '../lib/supabase';
import { usePressAnimation } from '../lib/AnimatedCard';

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

/** Each message bubble: fade + slide-up entrance + press scale */
function MessageBubble({ item, isMine, onPress, onLongPress }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;
  const started = useRef(false);
  const { scale, onPressIn, onPressOut } = usePressAnimation(0.97);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [opacity, translateY]);

  const messageContent = item.image_url ? (
    <Image source={{ uri: item.image_url }} style={styles.chatImage} resizeMode="cover" />
  ) : (
    <Text style={[styles.messageText, isMine ? styles.myMessageText : styles.theirMessageText]}>
      {item.content}
    </Text>
  );

  return (
    <AnimatedTouchable
      activeOpacity={0.85}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[
        item.image_url ? styles.imageBubble : styles.messageBubble, 
        isMine ? styles.myMessage : styles.theirMessage,
        { opacity, transform: [{ translateY }, { scale }] }
      ]}
    >
      {messageContent}
    </AnimatedTouchable>
  );
}

export default function ChatScreen({ route, navigation }) {
  const { receiverId, receiverName } = route.params;
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [currentUserId, setCurrentUserId] = useState(null);
  const [uploading, setUploading] = useState(false); 
  
  const [imageModalVisible, setImageModalVisible] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  
  const [actionMenuVisible, setActionMenuVisible] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState(null);
  
  const [editingMessageId, setEditingMessageId] = useState(null);

  const flatListRef = useRef(null); 
  const currentUserIdRef = useRef(null);

  const backPress = usePressAnimation(0.92);
  const reportPress = usePressAnimation(0.92);
  const imageBtnPress = usePressAnimation(0.9);
  const sendBtnPress = usePressAnimation(0.93);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    });
  }, []);

  useEffect(() => {
    let messageSubscription;

    async function initializeChat() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);
      currentUserIdRef.current = user.id;

      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .or(`and(sender_id.eq.${user.id},receiver_id.eq.${receiverId}),and(sender_id.eq.${receiverId},receiver_id.eq.${user.id})`)
        .order('created_at', { ascending: true });

      if (!error) {
        setMessages(data || []);
        setTimeout(() => flatListRef.current?.scrollToEnd({ animated: false }), 300);
      }

      messageSubscription = supabase
        .channel('chat_room_' + user.id + '_' + receiverId)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, payload => {
            const newMsg = payload.new;
            if (
              (newMsg.sender_id === user.id && newMsg.receiver_id === receiverId) ||
              (newMsg.sender_id === receiverId && newMsg.receiver_id === user.id)
            ) {
              setMessages(prev => {
                // Dedup exact id OR already-reconciled _realId
                if (prev.some(m => m.id === newMsg.id || m._realId === newMsg.id)) return prev;

                // Reconcile optimistic message from me
                if (newMsg.sender_id === user.id) {
                  const optIdx = prev.findIndex(
                    m => m._optimistic && !m._realId && m.sender_id === newMsg.sender_id &&
                         // text: match content
                         ((newMsg.content && m.content === newMsg.content) ||
                          // image: match empty content + local uri
                          (!newMsg.content && !m.content && m.image_url))
                  );
                  if (optIdx !== -1) {
                    const next = [...prev];
                    next[optIdx] = {
                      ...next[optIdx],
                      _realId: newMsg.id,
                      _optimistic: false,
                      created_at: newMsg.created_at,
                      image_url: newMsg.image_url || next[optIdx].image_url,
                    };
                    return next;
                  }
                }

                return [...prev, newMsg];
              });
              scrollToBottom();
            }
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, payload => {
            setMessages(prev => prev.map(m => {
              if (m.id === payload.new.id || m._realId === payload.new.id) {
                // preserve internal id to avoid row re-mount
                return { ...m, ...payload.new, _realId: m._realId || payload.new.id, _editing: false };
              }
              return m;
            }));
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, payload => {
            setMessages(prev => prev.filter(m => m.id !== payload.old.id && m._realId !== payload.old.id));
        })
        .subscribe();
    }

    initializeChat();

    return () => {
      if (messageSubscription) supabase.removeChannel(messageSubscription);
    };
  }, [receiverId, scrollToBottom]);

  // ⚡ INSTANT OPTIMISTIC SEND (edit + new)
  async function handleSendMessage() {
    const text = newMessage.trim();
    if (!text) return;

    // ===== EDIT MODE =====
    if (editingMessageId) {
      const oldMsg = messages.find(m => m.id === editingMessageId || m._realId === editingMessageId);
      if (!oldMsg) return;

      // Optimistic update
      setMessages(prev => prev.map(m =>
        (m.id === editingMessageId || m._realId === editingMessageId)
          ? { ...m, content: text, _editing: true }
          : m
      ));
      setEditingMessageId(null);
      setNewMessage('');

      try {
        const { error } = await supabase
          .from('messages')
          .update({ content: text })
          .eq('id', oldMsg._realId || oldMsg.id);
        if (error) throw error;
        setMessages(prev => prev.map(m =>
          (m.id === oldMsg.id) ? { ...m, _editing: false } : m
        ));
      } catch (e) {
        // rollback
        setMessages(prev => prev.map(m =>
          (m.id === oldMsg.id) ? { ...m, content: oldMsg.content, _editing: false } : m
        ));
        setNewMessage(text);
        setEditingMessageId(oldMsg.id);
        Alert.alert('Error', e.message);
      }
      return;
    }

    // ===== NEW MESSAGE =====
    if (!currentUserIdRef.current) return;
    if (text.length > 2000) return Alert.alert('Too Long', 'Max 2000 characters');

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimisticMsg = {
      id: tempId,
      sender_id: currentUserIdRef.current,
      receiver_id: receiverId,
      content: text,
      image_url: null,
      created_at: new Date().toISOString(),
      _optimistic: true,
    };

    setNewMessage('');
    setMessages(prev => [...prev, optimisticMsg]);
    scrollToBottom();

    try {
      const { data: realMsg, error } = await supabase
        .from('messages')
        .insert([{
          sender_id: currentUserIdRef.current,
          receiver_id: receiverId,
          content: text,
          image_url: null
        }])
        .select()
        .single();

      if (error) throw error;

      setMessages(prev => prev.map(m => m.id === tempId ? {
        ...m,
        _realId: realMsg.id,
        _optimistic: false,
        created_at: realMsg.created_at,
      } : m));
    } catch (e) {
      setMessages(prev => prev.filter(m => m.id !== tempId));
      setNewMessage(text);
      Alert.alert('Error', e.message || 'Failed to send message');
    }
  }

  // ⚡ OPTIMISTIC IMAGE SEND
  async function pickAndSendImage() {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permissionResult.granted === false) return Alert.alert("Permission Required");

    const pickerResult = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: true, quality: 0.4, base64: true, 
    });

    if (pickerResult.canceled) return;

    const asset = pickerResult.assets[0];
    const localUri = asset.uri;
    const base64 = asset.base64;

    // Optimistic image placeholder (shows local URI instantly)
    const tempId = `temp-img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimisticMsg = {
      id: tempId,
      sender_id: currentUserIdRef.current,
      receiver_id: receiverId,
      content: '',
      image_url: localUri,
      created_at: new Date().toISOString(),
      _optimistic: true,
    };
    setMessages(prev => [...prev, optimisticMsg]);
    scrollToBottom();
    setUploading(true);

    try {
      const fileName = `${currentUserIdRef.current}-${Date.now()}.jpeg`;
      const { error: uploadError } = await supabase.storage
        .from('chat-images')
        .upload(fileName, decode(base64), { contentType: 'image/jpeg' });
      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage.from('chat-images').getPublicUrl(fileName);

      const { data: realMsg, error } = await supabase
        .from('messages')
        .insert([{ sender_id: currentUserIdRef.current, receiver_id: receiverId, content: '', image_url: publicUrl }])
        .select()
        .single();
      if (error) throw error;

      setMessages(prev => prev.map(m => m.id === tempId ? {
        ...m,
        _realId: realMsg.id,
        _optimistic: false,
        image_url: realMsg.image_url,
        created_at: realMsg.created_at,
      } : m));
    } catch (error) {
      setMessages(prev => prev.filter(m => m.id !== tempId));
      Alert.alert("Upload Error", error.message);
    } finally {
      setUploading(false);
    }
  }

  const handleCopy = async () => {
    if (selectedMessage?.content) {
      await Clipboard.setStringAsync(selectedMessage.content);
      Alert.alert("Copied", "Text copied to clipboard!");
    }
    setActionMenuVisible(false);
  };

  const handleEdit = () => {
    if (selectedMessage?._optimistic && !selectedMessage?._realId) {
      Alert.alert('Sending...', 'Please wait a moment.');
      setActionMenuVisible(false);
      return;
    }
    setEditingMessageId(selectedMessage._realId || selectedMessage.id);
    setNewMessage(selectedMessage.content);
    setActionMenuVisible(false);
  };

  const handleDelete = async () => {
    if (!selectedMessage) return;
    const msgId = selectedMessage._realId || selectedMessage.id;
    const imageUrl = selectedMessage.image_url;
    const internalId = selectedMessage.id;
    setActionMenuVisible(false); 
    setSelectedMessage(null);

    // Optimistic remove
    setMessages(prev => prev.filter(m => m.id !== internalId && m._realId !== msgId));

    try {
      // Delete image from storage if present (skip for local file:// URIs)
      if (imageUrl && !imageUrl.startsWith('file://')) {
        const fileName = imageUrl.split('/').pop().split('?')[0];
        if (fileName) {
          const { error: storageError } = await supabase.storage
            .from('chat-images')
            .remove([fileName]);
          if (storageError) {
            console.log("Storage delete warning:", storageError.message);
          }
        }
      }

      const { error } = await supabase
        .from('messages')
        .delete()
        .eq('id', msgId);

      if (error) throw error;
    } catch (error) {
      Alert.alert("Delete Error", error.message);
    }
  };

  const renderMessage = ({ item }) => {
    const isMyMessage = item.sender_id === currentUserId;
    return (
      <MessageBubble
        item={item}
        isMine={isMyMessage}
        onPress={() => {
          if (item.image_url) {
            setSelectedImage(item.image_url);
            setImageModalVisible(true);
          }
        }}
        onLongPress={() => {
          if (item._optimistic && !item._realId) {
            Alert.alert('Sending...', 'Please wait a moment.');
            return;
          }
          setSelectedMessage(item);
          setActionMenuVisible(true);
        }}
      />
    );
  };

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
        <Text style={styles.headerTitle}>{receiverName}</Text>
        
        <AnimatedTouchable
          style={[styles.reportBtn, { transform: [{ scale: reportPress.scale }] }]}
          onPressIn={reportPress.onPressIn}
          onPressOut={reportPress.onPressOut}
          activeOpacity={0.9}
          onPress={() =>
            navigation.navigate('ReportUser', {
              reportedUserId: receiverId,
              reportedUserName: receiverName,
            })
          }
        >
          <Text style={styles.reportBtnText}>⚠️ Report</Text>
        </AnimatedTouchable>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboardView}>
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderMessage}
          contentContainerStyle={styles.chatContent}
          showsVerticalScrollIndicator={false}
          style={{ flex: 1 }} 
          ListHeaderComponent={
            <View style={styles.safetyBanner}>
              <Text style={styles.safetyBannerText}>
                🛡️ নিরাপত্তা: কেউ র্যাগিং বা হয়রানি করলে সাথে সাথে ⚠️ Report চাপুন।
              </Text>
            </View>
          }
        />

        <View style={styles.inputContainer}>
          <AnimatedTouchable
            style={[styles.imageBtn, { transform: [{ scale: imageBtnPress.scale }] }]}
            onPress={pickAndSendImage}
            onPressIn={imageBtnPress.onPressIn}
            onPressOut={imageBtnPress.onPressOut}
            activeOpacity={0.9}
            disabled={uploading}
          >
            {uploading ? <ActivityIndicator size="small" color="#8b5cf6" /> : <Text style={{ fontSize: 22 }}>🖼️</Text>}
          </AnimatedTouchable>

          <TextInput
            style={styles.textInput}
            placeholder={editingMessageId ? "Edit message..." : "Type a message..."}
            placeholderTextColor="#94a3b8"
            value={newMessage}
            onChangeText={setNewMessage}
            multiline
          />
          <AnimatedTouchable
            style={[styles.sendBtn, { transform: [{ scale: sendBtnPress.scale }] }]}
            onPress={handleSendMessage}
            onPressIn={sendBtnPress.onPressIn}
            onPressOut={sendBtnPress.onPressOut}
            activeOpacity={0.9}
          >
            <Text style={styles.sendBtnText}>{editingMessageId ? "Update" : "Send"}</Text>
          </AnimatedTouchable>
        </View>
      </KeyboardAvoidingView>

      <Modal animationType="fade" transparent={true} visible={imageModalVisible} onRequestClose={() => setImageModalVisible(false)}>
        <View style={styles.modalContainer}>
          <TouchableOpacity style={styles.closeModalBtn} onPress={() => setImageModalVisible(false)}>
            <Text style={styles.closeModalText}>✕</Text>
          </TouchableOpacity>
          {selectedImage && <Image source={{ uri: selectedImage }} style={styles.fullImage} resizeMode="contain" />}
        </View>
      </Modal>

      <Modal animationType="slide" transparent={true} visible={actionMenuVisible} onRequestClose={() => setActionMenuVisible(false)}>
        <TouchableOpacity style={styles.actionModalOverlay} activeOpacity={1} onPressOut={() => setActionMenuVisible(false)}>
          <View style={styles.actionMenuContainer}>
            {selectedMessage?.content ? (
              <>
                <TouchableOpacity style={styles.actionBtn} onPress={handleCopy}>
                  <Text style={styles.actionText}>📋 Copy</Text>
                </TouchableOpacity>

                {selectedMessage?.sender_id === currentUserId && (
                  <TouchableOpacity style={styles.actionBtn} onPress={handleEdit}>
                    <Text style={styles.actionText}>✏️ Edit</Text>
                  </TouchableOpacity>
                )}
              </>
            ) : null}

            {selectedMessage?.sender_id === currentUserId && (
              <TouchableOpacity style={[styles.actionBtn, { borderBottomWidth: 0 }]} onPress={handleDelete}>
                <Text style={[styles.actionText, { color: '#ef4444' }]}>🗑️ Delete</Text>
              </TouchableOpacity>
            )}
          </View>
        </TouchableOpacity>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' }, 
  header: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between', 
    padding: 15, 
    backgroundColor: '#ffffff', 
    borderBottomWidth: 1, 
    borderBottomColor: '#e2e8f0', 
    paddingTop: Platform.OS === 'android' ? 40 : 15 
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b', textTransform: 'capitalize', flex: 1, textAlign: 'center' },
  reportBtn: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  reportBtnText: {
    color: '#dc2626',
    fontSize: 12,
    fontWeight: 'bold',
  },
  keyboardView: { flex: 1 },
  chatContent: { padding: 15 },
  safetyBanner: {
    backgroundColor: '#fef3c7',
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  safetyBannerText: {
    fontSize: 12,
    color: '#92400e',
    textAlign: 'center',
  },
  messageBubble: { padding: 14, borderRadius: 20, marginBottom: 12, maxWidth: '80%' },
  imageBubble: { padding: 5, borderRadius: 20, marginBottom: 12, maxWidth: '80%' },
  myMessage: { backgroundColor: '#8b5cf6', alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  theirMessage: { 
    backgroundColor: '#ffffff', 
    alignSelf: 'flex-start', 
    borderBottomLeftRadius: 4, 
    shadowColor: '#000', 
    shadowOffset: { width: 0, height: 1 }, 
    shadowOpacity: 0.05, 
    shadowRadius: 2, 
    elevation: 1, 
    borderWidth: 1, 
    borderColor: '#e2e8f0' 
  },
  messageText: { fontSize: 15, lineHeight: 22 },
  myMessageText: { color: '#ffffff' },
  theirMessageText: { color: '#1e293b' },
  chatImage: { width: 220, height: 220, borderRadius: 15 },
  inputContainer: { 
    flexDirection: 'row', 
    padding: 12, 
    backgroundColor: '#ffffff', 
    borderTopWidth: 1, 
    borderTopColor: '#e2e8f0', 
    alignItems: 'center', 
    paddingBottom: Platform.OS === 'ios' ? 25 : 12 
  },
  imageBtn: { padding: 8, marginRight: 5, justifyContent: 'center', alignItems: 'center' },
  textInput: { 
    flex: 1, 
    backgroundColor: '#f1f5f9', 
    color: '#1e293b', 
    borderRadius: 20, 
    paddingHorizontal: 16, 
    paddingVertical: 10, 
    maxHeight: 100, 
    fontSize: 15, 
    borderWidth: 1, 
    borderColor: '#e2e8f0' 
  },
  sendBtn: { 
    backgroundColor: '#8b5cf6', 
    borderRadius: 20, 
    paddingVertical: 12, 
    paddingHorizontal: 20, 
    marginLeft: 10, 
    justifyContent: 'center', 
    alignItems: 'center' 
  },
  sendBtnText: { color: '#ffffff', fontWeight: 'bold', fontSize: 15 },
  modalContainer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center', alignItems: 'center' },
  closeModalBtn: { position: 'absolute', top: Platform.OS === 'ios' ? 50 : 20, right: 20, zIndex: 1, padding: 10 },
  closeModalText: { color: '#ffffff', fontSize: 30, fontWeight: 'bold' },
  fullImage: { width: '100%', height: '80%' },
  actionModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  actionMenuContainer: { backgroundColor: '#ffffff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: Platform.OS === 'ios' ? 40 : 20 },
  actionBtn: { paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  actionText: { fontSize: 16, fontWeight: '500', color: '#1e293b' },
});