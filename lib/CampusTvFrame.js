import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity, Image, Animated,
  Modal, Alert, ActivityIndicator, Platform, SafeAreaView, PanResponder
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { supabase } from './supabase';
import { usePressAnimation } from './AnimatedCard';

export default function CampusTvFrame() {
  const navigation = useNavigation();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [viewerVisible, setViewerVisible] = useState(false);

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const addPress = usePressAnimation(0.93);

  const isAnimatingRef = useRef(false);
  const currentIndexRef = useRef(0);
  useEffect(() => { currentIndexRef.current = currentIndex; }, [currentIndex]);

  useFocusEffect(useCallback(() => { loadPosts(); }, []));

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.25, duration: 700, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [pulseAnim]);

  // Slide change function (used by auto + manual controls)
  const goToSlide = useCallback((nextIndex) => {
    if (posts.length < 2 || isAnimatingRef.current) return;
    const normalized = ((nextIndex % posts.length) + posts.length) % posts.length;
    if (normalized === currentIndexRef.current) return;

    isAnimatingRef.current = true;
    Animated.timing(fadeAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => {
      setCurrentIndex(normalized);
      currentIndexRef.current = normalized;
      Animated.timing(fadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start(() => {
        isAnimatingRef.current = false;
      });
    });
  }, [posts.length, fadeAnim]);

  // Auto-slide every 5s (resets on manual change because currentIndex is a dependency)
  useEffect(() => {
    if (posts.length < 2) return;
    const timer = setInterval(() => {
      goToSlide(currentIndexRef.current + 1);
    }, 5000);
    return () => clearInterval(timer);
  }, [posts.length, currentIndex, goToSlide]);

  // Swipe gesture for manual navigation
  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, g) =>
      Math.abs(g.dx) > 15 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderRelease: (_, g) => {
      if (posts.length < 2) return;
      if (g.dx > 40) goToSlide(currentIndexRef.current - 1);
      else if (g.dx < -40) goToSlide(currentIndexRef.current + 1);
    },
  }), [posts.length, goToSlide]);

  async function loadPosts() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();

      const { data, error } = await supabase
        .from('campus_tv_posts')
        .select(`
          *,
          author:user_id (full_name, username),
          likes:campus_tv_likes (user_id)
        `)
        .eq('status', 'approved')
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) throw error;
      const enriched = (data || []).map((p) => ({
        ...p,
        liked_by_me: (p.likes || []).some((l) => l.user_id === user?.id),
      }));
      setPosts(enriched);
      setCurrentIndex((i) => (enriched.length === 0 ? 0 : Math.min(i, enriched.length - 1)));
    } catch (e) {
      console.log('TV load error:', e.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleLike(post) {
    try {
      const { data, error } = await supabase.rpc('toggle_tv_like', { p_post_id: post.id });
      if (error) throw error;
      setPosts((prev) => prev.map((p) => p.id === post.id
        ? { ...p, like_count: data.like_count, liked_by_me: data.liked }
        : p));
    } catch (e) { Alert.alert('Error', e.message); }
  }

  function promptReport(post) {
    if (Platform.OS === 'ios' && Alert.prompt) {
      Alert.prompt('Report Post', 'Describe the issue (min 10 chars):', async (details) => {
        if (!details || details.trim().length < 10) return Alert.alert('Too Short', 'Please write at least 10 characters.');
        try {
          const { error } = await supabase.rpc('report_tv_post', {
            p_post_id: post.id, p_reason: 'inappropriate', p_details: details.trim(),
          });
          if (error) throw error;
          Alert.alert('Reported ✅', 'Thanks! We will review it.');
        } catch (e) { Alert.alert('Error', e.message); }
      });
    } else {
      Alert.alert('Report Post', 'Report this content? Our moderators will review it.', [
        { text: 'Cancel', style: 'cancel' },
        { text: '⚠️ Report', style: 'destructive', onPress: async () => {
          try {
            const { error } = await supabase.rpc('report_tv_post', {
              p_post_id: post.id, p_reason: 'inappropriate', p_details: 'Reported from mobile app',
            });
            if (error) throw error;
            Alert.alert('Reported ✅', 'Thanks! We will review it.');
          } catch (e) { Alert.alert('Error', e.message); }
        } },
      ]);
    }
  }

  const currentPost = posts[currentIndex];
  const currentUrl = currentPost
    ? supabase.storage.from('campus-tv').getPublicUrl(currentPost.image_path).data.publicUrl
    : null;

  return (
    <View style={styles.outer}>
      <View style={styles.tvWrapper}>
        {/* Soft glow strictly behind the bezel (no extra bottom extension) */}
        <View style={styles.glow} pointerEvents="none" />

        <View {...panResponder.panHandlers}>
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => currentPost && setViewerVisible(true)}
            disabled={!currentPost}
          >
            <View style={styles.bezel}>
              <View style={styles.bezelHighlight} />
              <View style={styles.screen}>
                {loading ? (
                  <View style={styles.screenEmpty}>
                    <ActivityIndicator color="#8b5cf6" />
                  </View>
                ) : currentPost ? (
                  <>
                    <Animated.Image
                      source={{ uri: currentUrl }}
                      style={[styles.slide, { opacity: fadeAnim }]}
                      resizeMode="cover"
                    />
                    <View style={styles.screenHighlight} pointerEvents="none" />
                    <View style={styles.liveBadge}>
                      <Animated.View style={[styles.liveDot, { opacity: pulseAnim }]} />
                      <Text style={styles.liveText}>LIVE</Text>
                    </View>

                    {/* Manual Left/Right controls */}
                    {posts.length > 1 && (
                      <>
                        <TouchableOpacity
                          style={[styles.navArrow, styles.navArrowLeft]}
                          onPress={() => goToSlide(currentIndexRef.current - 1)}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.navArrowText}>‹</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.navArrow, styles.navArrowRight]}
                          onPress={() => goToSlide(currentIndexRef.current + 1)}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.navArrowText}>›</Text>
                        </TouchableOpacity>
                      </>
                    )}

                    {/* Clickable dots */}
                    {posts.length > 1 && (
                      <View style={styles.dotsRow}>
                        {posts.slice(0, 8).map((_, i) => (
                          <TouchableOpacity
                            key={i}
                            onPress={() => goToSlide(i)}
                            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                          >
                            <View style={[styles.dot, i === currentIndex % 8 && styles.dotActive]} />
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </>
                ) : (
                  <View style={styles.screenEmpty}>
                    <Text style={styles.emptyIcon}>📺</Text>
                    <Text style={styles.emptyText}>Be the first to post!</Text>
                  </View>
                )}
              </View>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.footer}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>📺 Campus TV</Text>
          <Text style={styles.subtitle}>
            {currentPost ? `Posted by ${currentPost.author?.full_name || currentPost.author?.username || 'Student'}` : 'Bangladesh campuses together'}
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.addBtn, { transform: [{ scale: addPress.scale }] }]}
          onPress={() => navigation.navigate('AddToTv')}
          onPressIn={addPress.onPressIn}
          onPressOut={addPress.onPressOut}
          activeOpacity={0.9}
        >
          <Text style={styles.addBtnText}>+ Add</Text>
        </TouchableOpacity>
      </View>

      {/* Fullscreen Viewer */}
      <Modal
        visible={viewerVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setViewerVisible(false)}
      >
        <SafeAreaView style={styles.viewerContainer}>
          <View style={styles.viewerHeader}>
            <TouchableOpacity onPress={() => setViewerVisible(false)} style={{ padding: 10 }}>
              <Text style={styles.viewerClose}>✕</Text>
            </TouchableOpacity>
          </View>

          {currentPost && (
            <>
              <View style={styles.viewerImageWrap}>
                <Image source={{ uri: currentUrl }} style={styles.viewerImage} resizeMode="contain" />
                {posts.length > 1 && (
                  <>
                    <TouchableOpacity
                      style={[styles.viewerNav, { left: 10 }]}
                      onPress={() => goToSlide(currentIndexRef.current - 1)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.viewerNavText}>‹</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.viewerNav, { right: 10 }]}
                      onPress={() => goToSlide(currentIndexRef.current + 1)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.viewerNavText}>›</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>

              <View style={styles.viewerFooter}>
                <Text style={styles.viewerCaption}>{currentPost.caption}</Text>
                <Text style={styles.viewerAuthor}>
                  — {currentPost.author?.full_name || currentPost.author?.username || 'Student'}
                </Text>
                <View style={styles.viewerActions}>
                  <TouchableOpacity style={styles.viewerActionBtn} onPress={() => handleLike(currentPost)}>
                    <Text style={styles.viewerActionText}>
                      {currentPost.liked_by_me ? '❤️' : '🤍'} {currentPost.like_count || 0}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.viewerActionBtn}
                    onPress={() => { setViewerVisible(false); promptReport(currentPost); }}
                  >
                    <Text style={[styles.viewerActionText, { color: '#dc2626' }]}>⚠️ Report</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </>
          )}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { paddingHorizontal: 20, marginTop: 18, marginBottom: 4 },
  tvWrapper: { width: '100%', position: 'relative' },
  glow: {
    position: 'absolute',
    top: 6, bottom: 6, left: 6, right: 6,
    backgroundColor: 'rgba(139,92,246,0.22)',
    borderRadius: 20,
  },
  bezel: {
    width: '100%', padding: 8, backgroundColor: '#0a0a0a',
    borderRadius: 16, position: 'relative', overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
  bezelHighlight: {
    position: 'absolute', top: 0, left: 0, right: 0, height: '35%',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  screen: {
    width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000',
    borderRadius: 8, overflow: 'hidden', position: 'relative',
  },
  slide: { width: '100%', height: '100%' },
  screenHighlight: {
    position: 'absolute', top: 0, left: 0, right: 0, height: 30,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  screenEmpty: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyIcon: { fontSize: 40 },
  emptyText: { color: '#94a3b8', fontSize: 12, marginTop: 6 },

  liveBadge: {
    position: 'absolute', top: 8, right: 10, flexDirection: 'row',
    alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#ef4444', marginRight: 4 },
  liveText: { color: '#fff', fontSize: 9, fontWeight: 'bold', letterSpacing: 0.5 },

  navArrow: {
    position: 'absolute', top: '50%', marginTop: -18,
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center', alignItems: 'center',
  },
  navArrowLeft: { left: 6 },
  navArrowRight: { right: 6 },
  navArrowText: { color: '#fff', fontSize: 24, fontWeight: 'bold', lineHeight: 26, marginTop: -2 },

  dotsRow: {
    position: 'absolute', bottom: 8, alignSelf: 'center',
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 8, paddingVertical: 5, borderRadius: 10,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)', marginHorizontal: 3 },
  dotActive: { backgroundColor: '#fff' },

  footer: {
    flexDirection: 'row', alignItems: 'center',
    marginTop: 10, paddingHorizontal: 2,
  },
  title: { fontSize: 15, fontWeight: 'bold', color: '#1e293b' },
  subtitle: { fontSize: 11, color: '#64748b', marginTop: 2 },
  addBtn: {
    backgroundColor: '#8b5cf6', paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 12,
  },
  addBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },

  // Viewer
  viewerContainer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.96)' },
  viewerHeader: { alignItems: 'flex-end', paddingHorizontal: 10, paddingTop: 10 },
  viewerClose: { color: '#fff', fontSize: 26, fontWeight: 'bold' },
  viewerImageWrap: { flex: 1, width: '100%', justifyContent: 'center', position: 'relative' },
  viewerImage: { width: '100%', height: '100%' },
  viewerNav: {
    position: 'absolute', top: '50%', marginTop: -20,
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center', alignItems: 'center',
  },
  viewerNavText: { color: '#fff', fontSize: 28, fontWeight: 'bold', lineHeight: 30, marginTop: -2 },
  viewerFooter: { padding: 16, backgroundColor: 'rgba(0,0,0,0.8)' },
  viewerCaption: { color: '#fff', fontSize: 15, lineHeight: 21, fontWeight: '600' },
  viewerAuthor: { color: '#cbd5e1', fontSize: 12, marginTop: 4, fontStyle: 'italic' },
  viewerActions: { flexDirection: 'row', marginTop: 14, justifyContent: 'space-between' },
  viewerActionBtn: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 8,
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 10,
  },
  viewerActionText: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
});