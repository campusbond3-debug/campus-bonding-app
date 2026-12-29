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

/** প্রতিটি মেসেজ বাবলের entrance (fade + slide-up) + press scale */
function MessageBubble({ item, isMyMessage, onPress, onLongPress }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;
  const started = useRef(false);
  const { scale, onPressIn, onPressOut } = usePressAnimation(0.97);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacity, translateY]);

  const messageContent = item.image_url ? (
    <Image source={{ uri: item.image_url }} style={styles.chatImage} resizeMode="cover" />
  ) : (
    <Text style={[styles.messageText, isMyMessage ? styles.myMessageText : styles.theirMessageText]}>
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
        isMyMessage ? styles.myMessage : styles.theirMessage,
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

  // press-scale hooks for buttons
  const backPress = usePressAnimation(0.92);
  const reportPress = usePressAnimation(0.92);
  const imageBtnPress = usePressAnimation(0.9);
  const sendBtnPress = usePressAnimation(0.93);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, []);

  useEffect(() => {
    let messageSubscription;

    async function initializeChat() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);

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
                if (prev.some(m => m.id === newMsg.id)) return prev;
                return [...prev, newMsg];
              });
              scrollToBottom();
            }
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, payload => {
            setMessages(prev => prev.map(m => m.id === payload.new.id ? payload.new : m));
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, payload => {
            setMessages(prev => prev.filter(m => m.id !== payload.old.id));
        })
        .subscribe();
    }

    initializeChat();

    return () => {
      if (messageSubscription) supabase.removeChannel(messageSubscription);
    };
  }, [receiverId, scrollToBottom]);

  async function handleSendMessage() {
    if (newMessage.trim() === '') return;
    
    if (editingMessageId) {
      const { error } = await supabase
        .from('messages')
        .update({ content: newMessage.trim() })
        .eq('id', editingMessageId);
      
      if (error) alert(error.message);
      else {
        setEditingMessageId(null);
        setNewMessage('');
      }
    } else {
      const messageData = {
        sender_id: currentUserId,
        receiver_id: receiverId,
        content: newMessage.trim(),
        image_url: null 
      };
      setNewMessage(''); 
      
      const { error } = await supabase.from('messages').insert([messageData]);
      if (error) alert("Error sending message: " + error.message);
      else scrollToBottom();
    }
  }

  async function pickAndSendImage() {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permissionResult.granted === false) return Alert.alert("Permission Required");

    const pickerResult = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: true, quality: 0.4, base64: true, 
    });

    if (pickerResult.canceled) return;

    setUploading(true);
    try {
      const fileName = `${currentUserId}-${Date.now()}.jpeg`;
      const { error: uploadError } = await supabase.storage
        .from('chat-images')
        .upload(fileName, decode(pickerResult.assets[0].base64), { contentType: 'image/jpeg' });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage.from('chat-images').getPublicUrl(fileName);
      
      const { error } = await supabase.from('messages').insert([{ sender_id: currentUserId, receiver_id: receiverId, content: '', image_url: publicUrl }]);
      if (!error) scrollToBottom();

    } catch (error) {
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
    setEditingMessageId(selectedMessage.id);
    setNewMessage(selectedMessage.content);
    setActionMenuVisible(false);
  };

  // আপডেটেড handleDelete (Storage থেকেও ছবি মুছে ফেলবে)
  const handleDelete = async () => {
    const msgId = selectedMessage.id;
    const imageUrl = selectedMessage.image_url;
    setActionMenuVisible(false); 
    setSelectedMessage(null);

    try {
      // ১. ছবি থাকলে Storage থেকে মুছে ফেলা
      if (imageUrl) {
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

      // ২. ডেটাবেস থেকে মেসেজ ডিলিট করা
      const { error } = await supabase
        .from('messages')
        .delete()
        .eq('id', msgId);

      if (error) throw error;

      setMessages((prevMessages) => prevMessages.filter((msg) => msg.id !== msgId));
    } catch (error) {
      Alert.alert("Delete Error", error.message);
    }
  };

  const renderMessage = ({ item }) => {
    const isMyMessage = item.sender_id === currentUserId;
    return (
      <MessageBubble
        item={item}
        isMyMessage={isMyMessage}
        onPress={() => {
          if (item.image_url) {
            setSelectedImage(item.image_url);
            setImageModalVisible(true);
          }
        }}
        onLongPress={() => {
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

      {/* ফুল-স্ক্রিন ইমেজ মোডাল */}
      <Modal animationType="fade" transparent={true} visible={imageModalVisible} onRequestClose={() => setImageModalVisible(false)}>
        <View style={styles.modalContainer}>
          <TouchableOpacity style={styles.closeModalBtn} onPress={() => setImageModalVisible(false)}>
            <Text style={styles.closeModalText}>✕</Text>
          </TouchableOpacity>
          {selectedImage && <Image source={{ uri: selectedImage }} style={styles.fullImage} resizeMode="contain" />}
        </View>
      </Modal>

      {/* অ্যাকশন মেনু (Copy, Edit, Delete) */}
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