import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, FlatList, TouchableOpacity, 
  ActivityIndicator, Platform 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';

export default function QABoardScreen({ navigation }) {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    React.useCallback(() => {
      fetchQuestions();
    }, [])
  );

  async function fetchQuestions() {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('questions')
        .select(`
          *,
          author:user_id (
            email, role, full_name, username, account_type, academic_badge,
            admission_year, degree_duration_years, semester_duration_months,
            university:university_id (name, short_name)
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setQuestions(data || []);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }

  const renderQuestion = ({ item }) => {
    const author = item.author || {};
    const status = calculateAcademicStatus(author);
    const authorName = author.full_name || author.username || (author.email ? author.email.split('@')[0] : 'Unknown');
    const uniShort = author.university?.short_name || author.university?.name || '';

    return (
      <TouchableOpacity 
        style={styles.card} 
        onPress={() => navigation.navigate('QuestionDetails', { question: item })}
      >
        <Text style={styles.title}>{item.title}</Text>
        <Text style={styles.body} numberOfLines={2}>{item.body}</Text>
        
        <View style={styles.footer}>
          <View style={{ flex: 1 }}>
            <Text style={styles.author} numberOfLines={1}>
              Asked by: {authorName} {uniShort ? `• 🏛️ ${uniShort}` : ''}
            </Text>
            <View style={[styles.badgeInline, { backgroundColor: status.badgeBg }]}>
              <Text style={[styles.badgeInlineText, { color: status.badgeColor }]}>
                {status.badgeLabel}
              </Text>
            </View>
          </View>
          <Text style={styles.viewMore}>View Answers →</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Q&A Board</Text>
        <TouchableOpacity onPress={() => navigation.navigate('AskQuestion')} style={styles.addBtn}>
          <Text style={styles.addBtnText}>+ Ask</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      ) : (
        <FlatList
          data={questions}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderQuestion}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<Text style={styles.emptyText}>No questions yet. Ask the first one!</Text>}
        />
      )}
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
  addBtn: { backgroundColor: '#f3e8ff', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 15 },
  addBtnText: { color: '#8b5cf6', fontWeight: 'bold', fontSize: 14 },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 15 },
  card: { 
    backgroundColor: '#ffffff', padding: 15, borderRadius: 15, marginBottom: 15, 
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, 
    shadowRadius: 5, elevation: 2 
  },
  title: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', marginBottom: 8 },
  body: { fontSize: 14, color: '#64748b', lineHeight: 20, marginBottom: 12 },
  footer: { 
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', 
    borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 10 
  },
  author: { fontSize: 12, color: '#475569', textTransform: 'capitalize' },
  badgeInline: { alignSelf: 'flex-start', paddingVertical: 2, paddingHorizontal: 8, borderRadius: 10, marginTop: 4 },
  badgeInlineText: { fontSize: 10, fontWeight: 'bold' },
  viewMore: { fontSize: 12, color: '#8b5cf6', fontWeight: 'bold', marginLeft: 10 },
  emptyText: { textAlign: 'center', color: '#94a3b8', marginTop: 50 },
});