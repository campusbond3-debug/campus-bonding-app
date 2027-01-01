import React, { useState } from 'react';
import { 
  StyleSheet, Text, View, SafeAreaView, TouchableOpacity, 
  Alert, ActivityIndicator, Platform, ScrollView, Modal, TextInput, Switch, Share 
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { calculateAcademicStatus } from '../lib/academicStatus';

const ROLE_OPTIONS = [
  { key: 'advisor', label: '👨‍🏫 Advisor' },
  { key: 'president', label: '👑 President' },
  { key: 'general_secretary', label: '📝 General Secretary' },
  { key: 'committee', label: '🛡️ Committee Member' },
  { key: 'member', label: '👤 General Member' },
];

export default function ClubDetailsScreen({ route, navigation }) {
  const { club } = route.params;
  const [members, setMembers] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [myApplication, setMyApplication] = useState(null);
  const [canManage, setCanManage] = useState(false);
  const [canAssignRoles, setCanAssignRoles] = useState(false);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [myProfile, setMyProfile] = useState(null);
  const [roleModalVisible, setRoleModalVisible] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);

  // Notices
  const [notices, setNotices] = useState([]);
  const [noticesModalVisible, setNoticesModalVisible] = useState(false);
  const [noticePostVisible, setNoticePostVisible] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeContent, setNoticeContent] = useState('');
  const [noticePinned, setNoticePinned] = useState(false);
  const [postingNotice, setPostingNotice] = useState(false);

  useFocusEffect(
    React.useCallback(() => {
      fetchDetails();
    }, [])
  );

  async function fetchDetails() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);

      const { data: profile } = await supabase
        .from('profiles')
        .select('is_admin, is_super_admin, moderator_university_id')
        .eq('id', user.id)
        .single();
      setMyProfile(profile || null);

      const isSuper = !!profile?.is_super_admin;
      const isMod = isSuper || (
        profile?.is_admin && profile?.moderator_university_id === club.university_id
      );
      const isCreator = club.created_by === user.id;

      const { data: membersData, error } = await supabase
        .from('club_members')
        .select(`
          *,
          user:user_id (
            full_name, username, faculty, department, account_type, academic_badge,
            admission_year, degree_duration_years, semester_duration_months
          )
        `)
        .eq('club_id', club.id)
        .eq('status', 'approved')
        .order('created_at', { ascending: true });

      if (error) throw error;
      const mList = membersData || [];
      setMembers(mList);

      const myCommittee = mList.some(
        m => m.user_id === user.id && ['advisor','president','general_secretary','committee'].includes((m.role || '').toLowerCase())
      );
      setCanManage(!!(isSuper || isMod || isCreator || myCommittee));
      setCanAssignRoles(!!(isSuper || isMod || isCreator));

      const { data: appData } = await supabase
        .from('club_applications')
        .select('id, status, rejection_note')
        .eq('club_id', club.id)
        .eq('user_id', user.id)
        .maybeSingle();

      setMyApplication(appData || null);

      if (isSuper || isMod || isCreator || myCommittee) {
        const { count } = await supabase
          .from('club_applications')
          .select('id', { count: 'exact', head: true })
          .eq('club_id', club.id)
          .eq('status', 'pending');
        setPendingCount(count || 0);
      }

      // Load notices
      const { data: noticesData } = await supabase
        .from('club_notices')
        .select(`
          *,
          author:author_id (
            full_name, username, role, account_type, academic_badge,
            admission_year, degree_duration_years, semester_duration_months
          )
        `)
        .eq('club_id', club.id)
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(50);
      setNotices(noticesData || []);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  // ===== 📤 EXPORT MEMBERS =====
  async function exportMembers() {
    if (!members || members.length === 0) {
      return Alert.alert('No Members', 'There are no approved members to export yet.');
    }

    const roleOrder = ['advisor', 'president', 'general_secretary', 'committee', 'member'];
    const roleLabels = {
      advisor: '👨‍🏫 Advisor',
      president: '👑 President',
      general_secretary: '📝 General Secretary',
      committee: '🛡️ Committee Member',
      member: '👤 Member',
    };

    const sorted = [...members].sort((a, b) => {
      const ra = roleOrder.indexOf((a.role || 'member').toLowerCase());
      const rb = roleOrder.indexOf((b.role || 'member').toLowerCase());
      return ra - rb;
    });

    const committee = sorted.filter(m => (m.role || 'member').toLowerCase() !== 'member');
    const general = sorted.filter(m => (m.role || 'member').toLowerCase() === 'member');

    const formatMember = (m, index) => {
      const u = m.user || {};
      const name = u.full_name || u.username || 'Unknown';
      const username = u.username ? ` (@${u.username})` : '';
      const roleKey = (m.role || 'member').toLowerCase();
      const rolePrefix = roleKey !== 'member' ? `${roleLabels[roleKey] || '👤 Member'} — ` : '';
      const badge = calculateAcademicStatus(u);
      const faculty = u.department || u.faculty || u.account_type || 'N/A';
      const batch = u.admission_year ? `Batch ${u.admission_year}` : '';
      const badgeStr = badge?.badgeLabel || '';
      const details = [faculty, batch, badgeStr].filter(Boolean).join(' • ');
      return `${index}. ${rolePrefix}${name}${username}\n   📚 ${details}`;
    };

    let text = `🏛️ ${club.name} — Member Directory\n`;
    text += `📅 Exported: ${new Date().toLocaleDateString()}\n`;
    text += `👥 Total Approved Members: ${members.length}\n\n`;

    if (committee.length > 0) {
      text += `🛡️ COMMITTEE & ADVISORS (${committee.length})\n`;
      committee.forEach((m, i) => { text += formatMember(m, i + 1) + '\n'; });
      text += `\n`;
    }
    if (general.length > 0) {
      text += `👥 GENERAL MEMBERS (${general.length})\n`;
      general.forEach((m, i) => { text += formatMember(m, i + 1) + '\n'; });
      text += `\n`;
    }
    text += `— Exported via Campus Bonding`;

    try {
      await Share.share({
        title: `${club.name} — Member List`,
        message: text,
      });
    } catch (e) {
      Alert.alert('Share Error', e.message);
    }
  }

  async function postNotice() {
    if (!noticeTitle.trim() || !noticeContent.trim()) {
      return Alert.alert('Required', 'Title and content are both required.');
    }
    setPostingNotice(true);
    try {
      const { error } = await supabase.from('club_notices').insert({
        club_id: club.id,
        author_id: currentUserId,
        title: noticeTitle.trim(),
        content: noticeContent.trim(),
        is_pinned: noticePinned,
      });
      if (error) throw error;
      setNoticePostVisible(false);
      setNoticeTitle('');
      setNoticeContent('');
      setNoticePinned(false);
      Alert.alert('Posted ✅', 'Notice has been posted.');
      fetchDetails();
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setPostingNotice(false);
    }
  }

  async function deleteNotice(noticeId) {
    Alert.alert('Delete Notice', 'Delete this notice?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('club_notices').delete().eq('id', noticeId);
          if (error) Alert.alert('Error', error.message);
          else setNotices(prev => prev.filter(n => n.id !== noticeId));
        }
      }
    ]);
  }

  async function deleteClub() {
    Alert.alert('Delete Club', 'This will permanently delete the club and its applications.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('clubs').delete().eq('id', club.id);
          if (error) Alert.alert('Error', error.message);
          else navigation.goBack();
        }
      }
    ]);
  }

  async function changeMemberRole(memberId, newRole) {
    setRoleModalVisible(false);
    try {
      const { error } = await supabase
        .from('club_members')
        .update({ role: newRole })
        .eq('id', memberId);
      if (error) throw error;
      Alert.alert('Updated ✅', 'Role updated successfully.');
      fetchDetails();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  }

  const isSuper = !!myProfile?.is_super_admin;
  const isModerator = !!myProfile?.is_admin && !isSuper;
  const isCreator = club.created_by === currentUserId;
  const myMember = members.find(m => m.user_id === currentUserId);
  const myClubRole = (myMember?.role || '').toLowerCase();

  const canAssignAllRoles = isSuper || isCreator || ['advisor','president'].includes(myClubRole);
  const canAssignAdvisorPresident = isModerator || ['committee','general_secretary'].includes(myClubRole);
  const canChangeRoles = canAssignAllRoles || canAssignAdvisorPresident;

  const allowedRoleOptions = canAssignAllRoles
    ? ROLE_OPTIONS
    : ROLE_OPTIONS.filter(r => ['advisor','president'].includes(r.key));

  const committeeMembers = members.filter(m =>
    ['advisor','president','general_secretary','committee'].includes((m.role || '').toLowerCase())
  );
  const generalMembers = members.filter(m =>
    !['advisor','president','general_secretary','committee'].includes((m.role || '').toLowerCase())
  );

  const canSeeChat = !!myMember || isCreator || isSuper;

  const roleLabel = (r) => {
    switch ((r || '').toLowerCase()) {
      case 'advisor': return '👨‍🏫 Advisor';
      case 'president': return '👑 President';
      case 'general_secretary': return '📝 General Secretary';
      case 'committee': return '🛡️ Committee Member';
      default: return '👤 Member';
    }
  };

  const renderNoticeCard = (n, compact = false) => (
    <TouchableOpacity
      key={n.id}
      style={styles.noticeCard}
      activeOpacity={0.85}
      onLongPress={() => {
        if (n.author_id === currentUserId || canManage) deleteNotice(n.id);
      }}
    >
      {n.is_pinned && (
        <View style={styles.pinnedBanner}>
          <Text style={styles.pinnedText}>📌 Pinned</Text>
        </View>
      )}
      <Text style={styles.noticeTitleText}>{n.title}</Text>
      <Text style={styles.noticeContentText} numberOfLines={compact ? 3 : undefined}>{n.content}</Text>
      <View style={styles.noticeFooter}>
        <Text style={styles.noticeAuthor}>— {n.author?.full_name || n.author?.username || 'Manager'}</Text>
        <Text style={styles.noticeDate}>
          {new Date(n.created_at).toLocaleDateString()}
        </Text>
      </View>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loader}><ActivityIndicator size="large" color="#8b5cf6" /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{club.name}</Text>
        {canAssignRoles ? (
          <TouchableOpacity onPress={deleteClub}>
            <Text style={{ fontSize: 18 }}>🗑️</Text>
          </TouchableOpacity>
        ) : <View style={{ width: 30 }} />}
      </View>

      <ScrollView contentContainerStyle={{ padding: 15, paddingBottom: 60 }}>
        <View style={styles.topCard}>
          <Text style={styles.clubName}>{club.name}</Text>
          <Text style={styles.clubCategory}>📌 {club.category}</Text>
          {club.description ? <Text style={styles.clubDesc}>{club.description}</Text> : null}
          {club.advisor_name ? <Text style={styles.meta}>👨‍🏫 Advisor: {club.advisor_name}</Text> : null}
          {club.contact_email ? <Text style={styles.meta}>📧 {club.contact_email}</Text> : null}

          {myApplication ? (
            myApplication.status === 'pending' ? (
              <View style={styles.pendingBox}>
                <Text style={styles.pendingBoxText}>⏳ Membership Application Pending</Text>
              </View>
            ) : myApplication.status === 'approved' ? (
              <View style={styles.memberBox}>
                <Text style={styles.memberBoxText}>✅ You are an approved member</Text>
              </View>
            ) : (
              <View style={styles.rejectedBox}>
                <Text style={styles.rejectedBoxText}>❌ Application Rejected</Text>
                {myApplication.rejection_note ? (
                  <Text style={{ fontSize: 11, color: '#991b1b', marginTop: 4 }}>{myApplication.rejection_note}</Text>
                ) : null}
              </View>
            )
          ) : (
            <TouchableOpacity
              style={styles.joinBtn}
              onPress={() => navigation.navigate('ApplyClub', { club })}
            >
              <Text style={styles.joinBtnText}>📝 Apply for Membership</Text>
            </TouchableOpacity>
          )}
        </View>

        {canManage && (
          <View style={styles.managerPanel}>
            <Text style={styles.managerTitle}>🛡️ Committee Panel</Text>
            <TouchableOpacity
              style={styles.reviewAppsBtn}
              onPress={() => navigation.navigate('ClubApplicationsReview', { club })}
            >
              <Text style={styles.reviewAppsBtnText}>
                📥 Review Membership Applications ({pendingCount})
              </Text>
            </TouchableOpacity>
            {canAssignRoles && (
              <TouchableOpacity
                style={styles.manageCommitteeBtn}
                onPress={() => navigation.navigate('ManageClubCommittee', { club })}
              >
                <Text style={styles.manageCommitteeBtnText}>
                  ⚙️ Manage Committee & Advisors
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.manageCommitteeBtn, { marginTop: 8, borderColor: '#8b5cf6', backgroundColor: '#8b5cf6' }]}
              onPress={exportMembers}
            >
              <Text style={[styles.manageCommitteeBtnText, { color: '#fff' }]}>
                📤 Export Members List (Share)
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Club Chat Button */}
        {canSeeChat && (
          <TouchableOpacity
            style={styles.clubChatBtn}
            onPress={() => navigation.navigate('ClubChat', { club })}
          >
            <Text style={styles.clubChatBtnText}>💬 Open Club Chat</Text>
          </TouchableOpacity>
        )}

        {/* Notices Section */}
        <View style={styles.noticesSection}>
          <View style={styles.noticesHeader}>
            <Text style={styles.noticesTitle}>📢 Notices ({notices.length})</Text>
            {canManage && (
              <TouchableOpacity
                style={styles.addNoticeBtn}
                onPress={() => setNoticePostVisible(true)}
              >
                <Text style={styles.addNoticeBtnText}>+ Post</Text>
              </TouchableOpacity>
            )}
          </View>

          {notices.length === 0 ? (
            <Text style={styles.emptyText}>No notices yet.</Text>
          ) : (
            <>
              {notices.slice(0, 3).map(n => renderNoticeCard(n, true))}
              {notices.length > 3 && (
                <TouchableOpacity
                  style={styles.viewAllNoticesBtn}
                  onPress={() => setNoticesModalVisible(true)}
                >
                  <Text style={styles.viewAllNoticesText}>View All {notices.length} Notices →</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>

        <Text style={styles.sectionTitle}>🏛️ Committee & Advisors ({committeeMembers.length})</Text>
        {committeeMembers.length === 0 ? (
          <Text style={styles.emptyText}>No committee assigned yet.</Text>
        ) : (
          committeeMembers.map(m => {
            const u = m.user || {};
            const displayName = u.full_name || u.username || 'User';
            const role = (m.role || '').toLowerCase();
            const isSelf = m.user_id === currentUserId;
            const canMakeCommittee = canAssignAllRoles && ['advisor','president'].includes(role) && !isSelf;

            return (
              <View key={m.id} style={styles.memberCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName}>{displayName}{isSelf ? ' (You)' : ''}</Text>
                  <Text style={styles.roleTag}>{roleLabel(m.role)}</Text>
                  {u.faculty ? <Text style={styles.memberMeta}>📚 {u.faculty}</Text> : null}
                </View>
                {!isSelf && canChangeRoles && (
                  <View style={{ alignItems: 'flex-end' }}>
                    {canMakeCommittee && (
                      <TouchableOpacity
                        style={styles.makeCommitteeBtn}
                        onPress={() => {
                          Alert.alert(
                            'Make Committee Member',
                            `Change ${displayName}'s role to Committee Member?`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              { text: 'Confirm', onPress: () => changeMemberRole(m.id, 'committee') }
                            ]
                          );
                        }}
                      >
                        <Text style={styles.makeCommitteeText}>🛡️ Make Committee</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={styles.changeRoleBtn}
                      onPress={() => { setSelectedMember(m); setRoleModalVisible(true); }}
                    >
                      <Text style={styles.changeRoleText}>✏️ Change Role</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })
        )}

        <Text style={styles.sectionTitle}>👥 Members ({generalMembers.length})</Text>
        {generalMembers.length === 0 ? (
          <Text style={styles.emptyText}>No members yet. Be the first to join!</Text>
        ) : (
          generalMembers.map(m => {
            const u = m.user || {};
            const displayName = u.full_name || u.username || 'User';
            const badge = calculateAcademicStatus(u);
            const isSelf = m.user_id === currentUserId;

            return (
              <View key={m.id} style={styles.memberCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName}>{displayName}{isSelf ? ' (You)' : ''}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                    <View style={[styles.badgeInline, { backgroundColor: badge.badgeBg }]}>
                      <Text style={[styles.badgeInlineText, { color: badge.badgeColor }]}>
                        {badge.badgeLabel}
                      </Text>
                    </View>
                    {u.faculty ? <Text style={styles.memberMeta}>  📚 {u.faculty}</Text> : null}
                  </View>
                </View>
                {!isSelf && canAssignAllRoles && (
                  <TouchableOpacity
                    style={styles.changeRoleBtn}
                    onPress={() => { setSelectedMember(m); setRoleModalVisible(true); }}
                  >
                    <Text style={styles.changeRoleText}>✏️ Change Role</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Role Change Modal */}
      <Modal
        visible={roleModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setRoleModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Assign Role</Text>
            <Text style={styles.modalSubtitle}>
              {selectedMember?.user?.full_name || selectedMember?.user?.username}
            </Text>

            {allowedRoleOptions.map((r) => (
              <TouchableOpacity
                key={r.key}
                style={[
                  styles.roleOption,
                  selectedMember?.role === r.key && styles.roleOptionActive,
                ]}
                onPress={() => changeMemberRole(selectedMember.id, r.key)}
              >
                <Text
                  style={[
                    styles.roleOptionText,
                    selectedMember?.role === r.key && styles.roleOptionTextActive,
                  ]}
                >
                  {r.label}
                </Text>
              </TouchableOpacity>
            ))}

            <TouchableOpacity style={styles.cancelBtn} onPress={() => setRoleModalVisible(false)}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Post Notice Modal */}
      <Modal
        visible={noticePostVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setNoticePostVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>📢 Post Notice</Text>

            <Text style={styles.inputLabel}>Title</Text>
            <TextInput
              style={styles.input}
              placeholder="Notice title"
              placeholderTextColor="#94a3b8"
              value={noticeTitle}
              onChangeText={setNoticeTitle}
              maxLength={200}
            />

            <Text style={styles.inputLabel}>Content</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Write the notice..."
              placeholderTextColor="#94a3b8"
              value={noticeContent}
              onChangeText={setNoticeContent}
              multiline
              maxLength={2000}
              textAlignVertical="top"
            />

            <View style={styles.pinRow}>
              <Text style={styles.inputLabel}>📌 Pin this notice</Text>
              <Switch
                value={noticePinned}
                onValueChange={setNoticePinned}
                trackColor={{ false: '#cbd5e1', true: '#8b5cf6' }}
                thumbColor={noticePinned ? '#fff' : '#f8fafc'}
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.noticeCancelBtn}
                onPress={() => {
                  setNoticePostVisible(false);
                  setNoticeTitle('');
                  setNoticeContent('');
                  setNoticePinned(false);
                }}
              >
                <Text style={styles.noticeCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.postBtn}
                onPress={postNotice}
                disabled={postingNotice}
              >
                {postingNotice
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={styles.postBtnText}>Post</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* View All Notices Modal */}
      <Modal
        visible={noticesModalVisible}
        animationType="slide"
        onRequestClose={() => setNoticesModalVisible(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          <View style={styles.header}>
            <TouchableOpacity onPress={() => setNoticesModalVisible(false)} style={styles.backBtn}>
              <Text style={styles.backBtnText}>← Back</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle} numberOfLines={1}>All Notices</Text>
            {canManage ? (
              <TouchableOpacity onPress={() => { setNoticesModalVisible(false); setNoticePostVisible(true); }}>
                <Text style={{ color: '#8b5cf6', fontWeight: 'bold' }}>+ Post</Text>
              </TouchableOpacity>
            ) : <View style={{ width: 50 }} />}
          </View>
          <ScrollView contentContainerStyle={{ padding: 15 }}>
            {notices.length === 0 ? (
              <Text style={styles.emptyText}>No notices yet.</Text>
            ) : (
              notices.map(n => renderNoticeCard(n, false))
            )}
          </ScrollView>
        </SafeAreaView>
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
  headerTitle: { fontSize: 17, fontWeight: 'bold', color: '#1e293b', flex: 1, textAlign: 'center' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topCard: { backgroundColor: '#fff', padding: 18, borderRadius: 15, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 18 },
  clubName: { fontSize: 21, fontWeight: 'bold', color: '#1e293b' },
  clubCategory: { fontSize: 13, color: '#6d28d9', fontWeight: 'bold', marginTop: 4 },
  clubDesc: { fontSize: 14, color: '#475569', lineHeight: 21, marginTop: 12 },
  meta: { fontSize: 13, color: '#64748b', marginTop: 8 },
  joinBtn: { backgroundColor: '#8b5cf6', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 18 },
  joinBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  pendingBox: { backgroundColor: '#fef3c7', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 18 },
  pendingBoxText: { color: '#92400e', fontWeight: 'bold', fontSize: 14 },
  memberBox: { backgroundColor: '#dcfce7', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 18 },
  memberBoxText: { color: '#166534', fontWeight: 'bold', fontSize: 14 },
  rejectedBox: { backgroundColor: '#fee2e2', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 18 },
  rejectedBoxText: { color: '#991b1b', fontWeight: 'bold', fontSize: 14 },
  managerPanel: { backgroundColor: '#ede9fe', padding: 15, borderRadius: 15, borderWidth: 1, borderColor: '#c4b5fd', marginBottom: 20 },
  managerTitle: { fontSize: 15, fontWeight: 'bold', color: '#5b21b6', marginBottom: 10 },
  reviewAppsBtn: { backgroundColor: '#8b5cf6', padding: 12, borderRadius: 10, alignItems: 'center', marginBottom: 8 },
  reviewAppsBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  manageCommitteeBtn: { backgroundColor: '#fff', padding: 12, borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: '#8b5cf6' },
  manageCommitteeBtnText: { color: '#6d28d9', fontWeight: 'bold', fontSize: 14 },

  clubChatBtn: {
    backgroundColor: '#8b5cf6', padding: 14, borderRadius: 12,
    alignItems: 'center', marginBottom: 18,
  },
  clubChatBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },

  noticesSection: { marginBottom: 18 },
  noticesHeader: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 10,
  },
  noticesTitle: { fontSize: 16, fontWeight: 'bold', color: '#1e293b' },
  addNoticeBtn: {
    backgroundColor: '#ede9fe', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10,
  },
  addNoticeBtnText: { color: '#6d28d9', fontWeight: 'bold', fontSize: 13 },

  noticeCard: {
    backgroundColor: '#fff', padding: 14, borderRadius: 12, marginBottom: 10,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  pinnedBanner: {
    alignSelf: 'flex-start', backgroundColor: '#fef3c7',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginBottom: 6,
  },
  pinnedText: { fontSize: 10, fontWeight: 'bold', color: '#92400e' },
  noticeTitleText: { fontSize: 15, fontWeight: 'bold', color: '#1e293b', marginBottom: 4 },
  noticeContentText: { fontSize: 13, color: '#475569', lineHeight: 19 },
  noticeFooter: {
    flexDirection: 'row', justifyContent: 'space-between',
    marginTop: 8, alignItems: 'center',
  },
  noticeAuthor: { fontSize: 11, color: '#64748b', fontStyle: 'italic' },
  noticeDate: { fontSize: 11, color: '#94a3b8' },

  viewAllNoticesBtn: { paddingVertical: 10, alignItems: 'center' },
  viewAllNoticesText: { color: '#8b5cf6', fontWeight: 'bold', fontSize: 13 },

  inputLabel: { fontSize: 13, fontWeight: 'bold', color: '#475569', marginBottom: 6, marginTop: 10 },
  input: {
    backgroundColor: '#f1f5f9', borderRadius: 10, padding: 12,
    fontSize: 14, color: '#1e293b',
  },
  textArea: { minHeight: 120, textAlignVertical: 'top' },
  pinRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginTop: 14,
  },
  modalActions: {
    flexDirection: 'row', justifyContent: 'flex-end', marginTop: 16,
  },
  noticeCancelBtn: { paddingVertical: 10, paddingHorizontal: 20, marginRight: 8 },
  noticeCancelText: { color: '#64748b', fontWeight: 'bold' },
  postBtn: {
    backgroundColor: '#8b5cf6', paddingVertical: 10, paddingHorizontal: 24, borderRadius: 10,
  },
  postBtnText: { color: '#fff', fontWeight: 'bold' },

  sectionTitle: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', marginBottom: 10, marginTop: 10 },
  memberCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  memberName: { fontSize: 14, fontWeight: 'bold', color: '#1e293b', textTransform: 'capitalize' },
  roleTag: { fontSize: 12, color: '#6d28d9', fontWeight: 'bold', marginTop: 2 },
  memberMeta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  badgeInline: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 10 },
  badgeInlineText: { fontSize: 10, fontWeight: 'bold' },
  makeCommitteeBtn: { backgroundColor: '#ede9fe', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, marginBottom: 5 },
  makeCommitteeText: { fontSize: 11, fontWeight: 'bold', color: '#6d28d9' },
  changeRoleBtn: { backgroundColor: '#f1f5f9', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 },
  changeRoleText: { fontSize: 11, fontWeight: 'bold', color: '#475569' },
  emptyText: { fontSize: 13, color: '#94a3b8', textAlign: 'center', marginTop: 8, marginBottom: 12 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalBox: { width: '88%', backgroundColor: '#fff', borderRadius: 15, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b', marginBottom: 4 },
  modalSubtitle: { fontSize: 13, color: '#64748b', marginBottom: 12 },
  roleOption: { padding: 12, borderRadius: 10, backgroundColor: '#f1f5f9', marginBottom: 8 },
  roleOptionActive: { backgroundColor: '#8b5cf6' },
  roleOptionText: { fontSize: 14, fontWeight: 'bold', color: '#334155' },
  roleOptionTextActive: { color: '#fff' },
  cancelBtn: { marginTop: 12, alignItems: 'center', paddingVertical: 10 },
  cancelBtnText: { color: '#64748b', fontWeight: 'bold' },
});