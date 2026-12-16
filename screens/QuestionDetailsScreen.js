import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TextInput, 
  TouchableOpacity, Alert, ActivityIndicator, KeyboardAvoidingView, 
  Platform, Modal 
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';

export default function QuestionDetailsScreen({ route, navigation }) {
  const { question } = route.params;
  const [answers, setAnswers] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [newAnswer, setNewAnswer] = useState('');
  const [actionMenuVisible, setActionMenuVisible] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [itemType, setItemType] = useState(null);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editText, setEditText] = useState('');

  useEffect(() => {
    fetchInitialData();
  }, []);

  async function fetchInitialData() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setCurrentUserId(user.id);

      const { data, error } = await supabase
        .from('answers')
        .select(`
          *,
          author:user_id (
            email, role, full_name, username, account_type, academic_badge,
            admission_year, degree_duration_years, semester_duration_months,
            university:university_id (name, short_name)
          )
        `)
        .eq('question_id', question.id)
        .order('created_at', { ascending: true });

      if (error) throw error;
      setAnswers(data || []);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function fetchAnswersOnly() {
    const { data, error } = await supabase
      .from('answers')
      .select(`
        *,
        author:user_id (
          email, role, full_name, username, account_type, academic_badge,
          admission_year, degree_duration_years, semester_duration_months,
          university:university_id (name, short_name)
        )
      `)
      .eq('question_id', question.id)
      .order('created_at', { ascending: true });

    if (!error) setAnswers(data || []);
  }

  async function handlePostAnswer() {
    if (newAnswer.trim() === '') return;
    setPosting(true);
    try {
      const { error } = await supabase.from('answers').insert([{
        question_id: question.id,
        user_id: currentUserId,
        body: newAnswer.trim()
      }]);

      if (error) throw error;
      setNewAnswer('');
      fetchAnswersOnly(); 
    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setPosting(false);
    }
  }

  const openActionMenu = (item, type) => {
    setSelectedItem(item);
    setItemType(type);
    setActionMenuVisible(true);
  };

  const handleCopy = async () => {
    const textToCopy = itemType === 'question'
      ? `${selectedItem.title}\n\n${selectedItem.body}`
      : selectedItem.body;
    await Clipboard.setStringAsync(textToCopy);
    Alert.alert("Copied", "Text copied to clipboard!");
    setActionMenuVisible(false);
  };

  const handleDelete = async () => {
    setActionMenuVisible(false);
    const table = itemType === 'question' ? 'questions' : 'answers';
    
    const { error } = await supabase.from(table).delete().eq('id', selectedItem.id);
    if (error) {
      Alert.alert("Error", error.message);
    } else {
      if (itemType === 'question') {
        Alert.alert("Deleted", "Question deleted successfully.");
        navigation.goBack();
      } else {
        fetchAnswersOnly();
      }
    }
  };

  const handleEdit = () => {
    setEditText(selectedItem.body);
    setActionMenuVisible(false);
    setEditModalVisible(true);
  };

  const saveEdit = async () => {
    if (editText.trim() === '') return;
    setEditModalVisible(false);

    const table = itemType === 'question' ? 'questions' : 'answers';
    const { error } = await supabase.from(table).update({ body: editText.trim() }).eq('id', selectedItem.id);

    if (error) {
      Alert.alert("Error", error.message);
    } else {
      if (itemType === 'question') {
        Alert.alert("Updated", "Question updated. Go back and re-open to see changes.");
        navigation.goBack(); 
      } else {
        fetchAnswersOnly();
      }
    }
  };

  const renderAnswer = ({ item }) => {
    const author = item.author || {};
    const status = calculateAcademicStatus(author);
    const displayName = author.full_name || author.username || (author.email ? author.email.split('@')[0] : 'Unknown');
    const uniShort = author.university?.short_name || author.university?.name || '';

    return (
      <TouchableOpacity 
        activeOpacity={0.8}
        onLongPress={() => openActionMenu(item, 'answer')}
        style={styles.answerCard}
      >
        <View style={styles.answerHeader}>
          <Text style={styles.answerAuthor}>{displayName}</Text>
          <View style={[styles.badgeInline, { backgroundColor: status.badgeBg }]}>
            <Text style={[styles.badgeInlineText, { color: status.badgeColor }]}>
              {status.badgeLabel}
            </Text>
          </View>
        </View>
        {uniShort ? <Text style={styles.answerMeta}>🏛️ {uniShort}</Text> : null}
        <Text style={styles.answerBody}>{item.body}</Text>
      </TouchableOpacity>
    );
  };

  const isMyQuestion = question.user_id === currentUserId;
  const qAuthor = question.author || {};
  const qStatus = calculateAcademicStatus(qAuthor);
  const qAuthorName = qAuthor.full_name || qAuthor.username || 'Unknown';

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Question Details</Text>
        <View style={styles.headerRightSpace} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <FlatList
          data={answers}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderAnswer}
          ListHeaderComponent={
            <TouchableOpacity 
              activeOpacity={0.8}
              onLongPress={() => openActionMenu(question, 'question')}
              style={styles.questionContainer}
            >
              <Text style={styles.questionTitle}>{question.title}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
                <Text style={styles.questionAuthor}>Asked by: {qAuthorName}</Text>
                <View style={[styles.badgeInline, { backgroundColor: qStatus.badgeBg, marginLeft: 8 }]}>
                  <Text style={[styles.badgeInlineText, { color: qStatus.badgeColor }]}>
                    {qStatus.badgeLabel}
                  </Text>
                </View>
              </View>
              <Text style={styles.questionBody}>{question.body}</Text>
              <Text style={styles.answersHeader}>Answers ({answers.length})</Text>
            </TouchableOpacity>
          }
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            loading 
              ? <ActivityIndicator size="large" color="#8b5cf6" /> 
              : <Text style={styles.emptyText}>No answers yet. Be the first to answer!</Text>
          }
        />

        <View style={styles.inputContainer}>
          <TextInput
            style={styles.textInput}
            placeholder="Write your answer..."
            placeholderTextColor="#94a3b8"
            value={newAnswer}
            onChangeText={setNewAnswer}
            multiline
          />
          <TouchableOpacity style={styles.sendBtn} onPress={handlePostAnswer} disabled={posting}>
            {posting ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.sendBtnText}>Send</Text>}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Action Menu */}
      <Modal animationType="slide" transparent={true} visible={actionMenuVisible} onRequestClose={() => setActionMenuVisible(false)}>
        <TouchableOpacity style={styles.actionModalOverlay} activeOpacity={1} onPressOut={() => setActionMenuVisible(false)}>
          <View style={styles.actionMenuContainer}>
            <TouchableOpacity style={styles.actionBtn} onPress={handleCopy}>
              <Text style={styles.actionText}>📋 Copy Text</Text>
            </TouchableOpacity>

            {((itemType === 'question' && isMyQuestion) || (itemType === 'answer' && selectedItem?.user_id === currentUserId)) && (
              <>
                <TouchableOpacity style={styles.actionBtn} onPress={handleEdit}>
                  <Text style={styles.actionText}>✏️ Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.actionBtn, { borderBottomWidth: 0 }]} onPress={handleDelete}>
                  <Text style={[styles.actionText, { color: '#ef4444' }]}>🗑️ Delete</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Edit Modal */}
      <Modal animationType="fade" transparent={true} visible={editModalVisible} onRequestClose={() => setEditModalVisible(false)}>
        <View style={styles.editModalOverlay}>
          <View style={styles.editModalContainer}>
            <Text style={styles.editModalTitle}>Edit {itemType === 'question' ? 'Question' : 'Answer'}</Text>
            <TextInput
              style={styles.editInput}
              value={editText}
              onChangeText={setEditText}
              multiline
            />
            <View style={styles.editModalButtons}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditModalVisible(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={saveEdit}>
                <Text style={styles.saveBtnText}>Save Changes</Text>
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
    padding: 15, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', 
    paddingTop: Platform.OS === 'android' ? 40 : 15 
  },
  backBtn: { padding: 5 },
  backBtnText: { fontSize: 16, color: '#8b5cf6', fontWeight: 'bold' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  headerRightSpace: { width: 50 },
  listContent: { padding: 15 },
  questionContainer: { 
    backgroundColor: '#ffffff', padding: 15, borderRadius: 15, marginBottom: 20, 
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, 
    shadowRadius: 5, elevation: 2 
  },
  questionTitle: { fontSize: 20, fontWeight: 'bold', color: '#1e293b', marginBottom: 8 },
  questionAuthor: { fontSize: 12, color: '#475569', textTransform: 'capitalize' },
  questionBody: { fontSize: 16, color: '#475569', lineHeight: 24, marginBottom: 15 },
  answersHeader: { 
    fontSize: 16, fontWeight: 'bold', color: '#8b5cf6', 
    borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 15 
  },
  answerCard: { 
    backgroundColor: '#ffffff', padding: 15, borderRadius: 15, marginBottom: 10, 
    borderWidth: 1, borderColor: '#e2e8f0' 
  },
  answerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  answerAuthor: { fontSize: 14, fontWeight: 'bold', color: '#1e293b', textTransform: 'capitalize' },
  answerMeta: { fontSize: 11, color: '#64748b', marginBottom: 4 },
  badgeInline: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 10 },
  badgeInlineText: { fontSize: 10, fontWeight: 'bold' },
  answerBody: { fontSize: 15, color: '#334155', lineHeight: 22 },
  emptyText: { textAlign: 'center', color: '#94a3b8', marginTop: 20 },
  inputContainer: { 
    flexDirection: 'row', padding: 12, backgroundColor: '#ffffff', 
    borderTopWidth: 1, borderTopColor: '#e2e8f0', alignItems: 'center', 
    paddingBottom: Platform.OS === 'ios' ? 25 : 12 
  },
  textInput: { 
    flex: 1, backgroundColor: '#f1f5f9', color: '#1e293b', borderRadius: 20, 
    paddingHorizontal: 16, paddingVertical: 10, maxHeight: 100, fontSize: 15 
  },
  sendBtn: { 
    backgroundColor: '#8b5cf6', borderRadius: 20, paddingVertical: 12, paddingHorizontal: 20, 
    marginLeft: 10, justifyContent: 'center', alignItems: 'center' 
  },
  sendBtnText: { color: '#ffffff', fontWeight: 'bold', fontSize: 15 },
  actionModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  actionMenuContainer: { 
    backgroundColor: '#ffffff', borderTopLeftRadius: 20, borderTopRightRadius: 20, 
    padding: 20, paddingBottom: Platform.OS === 'ios' ? 40 : 20 
  },
  actionBtn: { paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  actionText: { fontSize: 16, fontWeight: '500', color: '#1e293b' },
  editModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' },
  editModalContainer: { width: '90%', backgroundColor: '#ffffff', borderRadius: 15, padding: 20 },
  editModalTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b', marginBottom: 15 },
  editInput: { 
    backgroundColor: '#f1f5f9', borderRadius: 10, padding: 15, minHeight: 120, 
    textAlignVertical: 'top', fontSize: 16, color: '#1e293b', marginBottom: 20 
  },
  editModalButtons: { flexDirection: 'row', justifyContent: 'flex-end' },
  cancelBtn: { paddingVertical: 10, paddingHorizontal: 20, marginRight: 10 },
  cancelBtnText: { color: '#64748b', fontWeight: 'bold' },
  saveBtn: { backgroundColor: '#8b5cf6', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 10 },
  saveBtnText: { color: '#ffffff', fontWeight: 'bold' },
});