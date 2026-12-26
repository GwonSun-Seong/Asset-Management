// CommunityView.jsx - 커뮤니티 메인 3컬럼 뷰 (피드, 카테고리, 주간 인기글, 자산 포트폴리오 공유, 상세/작성 모달 연동)
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import PostCard from './PostCard';
import PostDetailModal from './PostDetailModal';
import PostWriteModal from './PostWriteModal';
import ProfileSettingsModal from './ProfileSettingsModal';
import { communityService } from './communityService';
import { getTierByNetWorth, BADGE_META_MAP } from './badgeConstants';

export default function CommunityView({
    supabase = null,
    currentUser = null,
    isAdmin = false,
    currentAppData = null,
    currentCalculation = null,
    onLogin = null,
    onUpdateAppDataField = null
}) {
    // 탭 및 필터 상태
    const [activeCategory, setActiveCategory] = useState('all'); // 'all' | 'free' | 'finance'
    const [sortOrder, setSortOrder] = useState('latest'); // 'latest' | 'popular'
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
    const [selectedTag, setSelectedTag] = useState(null);
    const [myPostsOnly, setMyPostsOnly] = useState(false);

    // 검색어 300ms 디바운스 (매 타자마다 DB 요청 방지 + 검색 시 1페이지로 리셋)
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearchQuery(prev => {
                if (prev !== searchQuery) setCurrentPage(1);
                return searchQuery;
            });
        }, 300);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    // 데이터 상태
    const [posts, setPosts] = useState([]);
    const [weeklyTop, setWeeklyTop] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const [myPostCount, setMyPostCount] = useState(0);
    const [pendingGuestSubmit, setPendingGuestSubmit] = useState(null); // { postInputData, isEdit, authorName }
    const pageSize = 10;

    // 내 포트폴리오 섹터 비중 계산 (남의 스냅샷과 비교 기능용)
    const mySectorShares = useMemo(() => {
        const assets = currentAppData?.assets;
        if (!assets || typeof assets !== 'object') return null;
        const sectorKeys = ['deposit', 'savings', 'investment', 'pension', 'realestate', 'car', 'misc'];
        const totals = {};
        let grandTotal = 0;
        sectorKeys.forEach(k => {
            const sum = (Array.isArray(assets[k]) ? assets[k] : []).reduce((acc, it) => acc + Math.max(0, Number(it?.amount || 0)), 0);
            if (sum > 0) {
                totals[k] = sum;
                grandTotal += sum;
            }
        });
        if (grandTotal <= 0) return null;
        const shares = {};
        Object.entries(totals).forEach(([k, val]) => {
            shares[k] = Number(((val / grandTotal) * 100).toFixed(1));
        });
        return shares;
    }, [currentAppData?.assets]);

    // 사용자 커뮤니티 프로필 상태 (닉네임, 뱃지)
    const [userProfile, setUserProfile] = useState(null);
    const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

    // 사용자 실제 자산 티어 계산
    const userTier = useMemo(() => {
        const netWorth = currentCalculation?.currentNet || 0;
        return getTierByNetWorth(netWorth);
    }, [currentCalculation]);

    // 모달 상태
    const [selectedPostId, setSelectedPostId] = useState(null);
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
    const [isWriteModalOpen, setIsWriteModalOpen] = useState(false);
    const [editingPost, setEditingPost] = useState(null);

    // 토스트 알림 상태
    const [toastMessage, setToastMessage] = useState(null);
    const showToast = (msg) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(null), 3000);
    };

    const currentUserId = currentUser?.id;
    const currentUserEmail = currentUser?.email;

    // 1. 게시글 목록 불러오기
    const loadPosts = useCallback(async (isSilent = false) => {
        // 이미 게시글이 있는 상태에서 배경 갱신 시에는 화면을 지우지 않고 백그라운드에서 교체 (깜빡임/글 사라짐 방지)
        if (!isSilent) {
            setPosts(prev => {
                if (prev.length === 0) setIsLoading(true);
                return prev;
            });
        }
        try {
            const queryToSearch = selectedTag ? `#${selectedTag}` : debouncedSearchQuery;
            const res = await communityService.fetchPosts(supabase, {
                category: activeCategory,
                sort: sortOrder,
                page: currentPage,
                pageSize,
                searchQuery: queryToSearch,
                currentUserId
            });

            let list = res.posts || [];
            if (myPostsOnly && currentUserId) {
                list = list.filter(p => p.user_id === currentUserId || (currentUserEmail && p.author_email === currentUserEmail));
            }
            setPosts(list);
            setTotalCount(res.totalCount || list.length);
        } catch (err) {
            console.error('Failed to load posts:', err);
        } finally {
            setIsLoading(false);
        }
    }, [supabase, activeCategory, sortOrder, currentPage, debouncedSearchQuery, selectedTag, myPostsOnly, currentUserId, currentUserEmail]);

    // 내 전체 작성글 수 조회 (페이지네이션 무관)
    const loadMyPostCount = useCallback(async () => {
        if (!currentUserId && !currentUserEmail) {
            setMyPostCount(0);
            return;
        }
        const cnt = await communityService.fetchUserPostCount(supabase, currentUserId, currentUserEmail);
        setMyPostCount(cnt);
    }, [supabase, currentUserId, currentUserEmail]);

    // 2. 주간 인기글 불러오기
    const loadWeeklyTop = useCallback(async () => {
        try {
            const topList = await communityService.fetchWeeklyTop(supabase);
            setWeeklyTop(topList || []);
        } catch (err) {
            console.error('Failed to load weekly top:', err);
        }
    }, [supabase]);

    // 3. 사용자 프로필 로드 (닉네임, 뱃지)
    const loadUserProfile = useCallback(async () => {
        if (!currentUserId) {
            setUserProfile(null);
            return;
        }
        const profile = await communityService.fetchUserProfile(supabase, currentUserId);
        setUserProfile(profile);
    }, [supabase, currentUserId]);

    // 필터/페이지/디바운스된 검색조건/카테고리 변경 시에만 게시글을 불러옴
    useEffect(() => {
        loadPosts();
    }, [activeCategory, sortOrder, currentPage, debouncedSearchQuery, selectedTag, myPostsOnly, supabase]);

    // 마운트 시 최초 1회만 주간 인기글 로드
    useEffect(() => {
        loadWeeklyTop();
    }, [loadWeeklyTop]);

    // 사용자 ID 변경 시 프로필 & 전체 작성글 수 로드
    useEffect(() => {
        loadUserProfile();
        loadMyPostCount();
    }, [currentUserId, loadUserProfile, loadMyPostCount]);

    // 글 작성 모달 열기 핸들러 (작성 화면 및 스냅샷 커스텀 테스트는 로그인 없이 자유롭게 진입 가능)
    const handleOpenWriteModal = () => {
        setIsWriteModalOpen(true);
    };

    // 새 글 등록 및 수정 완료 처리
    const handlePostCreated = async (postInputData, isEdit = false) => {
        let userId = currentUser?.id;
        let authorName = userProfile?.nickname || currentUser?.full_name || currentUser?.name || '익명';
        let authorEmail = currentUser?.email || null;

        if (supabase) {
            try {
                const { data: { session } } = await supabase.auth.getSession();
                if (session?.user) {
                    userId = session.user.id;
                    authorName = userProfile?.nickname || session.user.user_metadata?.full_name || session.user.user_metadata?.name || session.user.email?.split('@')[0] || authorName;
                    authorEmail = session.user.email;
                }
            } catch (err) {
                console.warn('Session check failed:', err);
            }
        }

        // 업로드/등록 단계에서 로그인 체크 (브라우저 window.confirm 대신 인앱 모달 사용)
        if (!userId) {
            setPendingGuestSubmit({ postInputData, isEdit, authorName });
            return;
        }

        await finalizePostSubmit({ postInputData, isEdit, userId, authorName, authorEmail });
    };

    const finalizePostSubmit = async ({ postInputData, isEdit, userId, authorName, authorEmail }) => {
        if (isEdit && postInputData.id) {
            const updated = await communityService.updatePost(supabase, postInputData.id, postInputData, userId);
            setIsWriteModalOpen(false);
            setEditingPost(null);
            showToast('게시글이 성공적으로 수정되었습니다.');
            setPosts(prev => prev.map(p => p.id === updated.id ? { ...p, ...updated } : p));
            loadWeeklyTop();
            return;
        }

        await communityService.createPost(supabase, {
            ...postInputData,
            user_id: userId,
            author_name: authorName,
            author_email: authorEmail
        });

        setIsWriteModalOpen(false);
        setEditingPost(null);
        showToast('게시글이 성공적으로 등록되었습니다.');
        loadPosts();
        loadWeeklyTop();
        loadMyPostCount();
    };

    // 게시글 수정 모달 열기
    const handleStartEditPost = (postToEdit) => {
        setEditingPost(postToEdit);
        setIsDetailModalOpen(false);
        setIsWriteModalOpen(true);
    };

    // 게시글 상세 열기
    const handleOpenPostDetail = (postId) => {
        setSelectedPostId(postId);
        setIsDetailModalOpen(true);
    };

    // 게시글 삭제 완료 처리
    const handlePostDeleted = (deletedPostId) => {
        setIsDetailModalOpen(false);
        setSelectedPostId(null);
        setPosts(prev => prev.filter(p => p.id !== deletedPostId));
        showToast('게시글이 삭제되었습니다.');
        loadWeeklyTop();
    };

    // 좋아요 토글 처리
    const handleLikeToggled = (postId, liked, newLikeCount) => {
        setPosts(prev => prev.map(p => p.id === postId ? { ...p, like_count: newLikeCount } : p));
        loadWeeklyTop();
    };

    // 인기 태그 목록 추출 (DB에 실제 존재하는 게시글 기반)
    const popularTags = useMemo(() => {
        const tagMap = {};
        posts.forEach(p => {
            if (p.tags && Array.isArray(p.tags)) {
                p.tags.forEach(t => {
                    if (t && typeof t === 'string' && t.trim()) {
                        const trimmed = t.trim();
                        tagMap[trimmed] = (tagMap[trimmed] || 0) + 1;
                    }
                });
            }
        });
        return Object.entries(tagMap)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([tag]) => tag);
    }, [posts]);

    // 카테고리 탭 목록 (자유주제, 재테크만 지원 + 전체)
    const categories = [
        { id: 'all', label: '전체', icon: '💬' },
        { id: 'free', label: '자유주제', icon: '☕' },
        { id: 'finance', label: '재테크', icon: '💰' }
    ];

    const totalPages = Math.ceil(totalCount / pageSize) || 1;

    return (
        <div className="w-full text-slate-800 dark:text-slate-100 transition-colors space-y-6">
            {/* 상단 알림 토스트 */}
            {toastMessage && (
                <div className="fixed top-20 right-6 z-50 bg-indigo-600 text-white px-5 py-3 rounded-xl shadow-xl font-bold text-sm flex items-center gap-2 animate-bounce">
                    <span>✨</span> {toastMessage}
                </div>
            )}

            {/* ============================================================ */}
            {/* 상단 통합 헤더 및 컨트롤 바 (Asset Planner 네이티브 디자인) */}
            {/* ============================================================ */}
            <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-200/80 dark:border-gray-700 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-xl font-black text-gray-900 dark:text-white tracking-tight">
                                💬 커뮤니티
                            </h1>
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300">
                                Open Forum
                            </span>
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            자산 관리 노하우와 재테크 인사이트를 함께 공유하고 성장하는 공간입니다.
                        </p>
                    </div>

                    {/* + 글쓰기 버튼 */}
                    <button
                        onClick={handleOpenWriteModal}
                        className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-sm transition-all hover:scale-102 active:scale-98 cursor-pointer"
                    >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
                        </svg>
                        새 글 쓰기
                    </button>
                </div>

                <div className="pt-3 border-t border-gray-100 dark:border-gray-700/60 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                    {/* 카테고리 필터 탭 */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 custom-scrollbar">
                        {categories.map(cat => {
                            const isActive = activeCategory === cat.id;
                            return (
                                <button
                                    key={cat.id}
                                    onClick={() => {
                                        setActiveCategory(cat.id);
                                        setCurrentPage(1);
                                    }}
                                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                                        isActive
                                            ? 'bg-indigo-600 text-white shadow-xs'
                                            : 'bg-gray-100 dark:bg-gray-700/70 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                                    }`}
                                >
                                    <span>{cat.icon}</span>
                                    <span>{cat.label}</span>
                                </button>
                            );
                        })}
                        {selectedTag && (
                            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-1.5 rounded-xl flex items-center gap-1">
                                #{selectedTag}
                                <button onClick={() => setSelectedTag(null)} className="hover:text-red-500 ml-1">×</button>
                            </span>
                        )}
                    </div>

                    {/* 검색 바 및 정렬 옵션 */}
                    <div className="flex items-center gap-2">
                        <div className="relative flex-1 sm:w-60">
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') loadPosts(); }}
                                placeholder="글 제목, 내용 검색..."
                                className="w-full pl-8 pr-7 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-hidden dark:text-white"
                            />
                            <svg className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                            {searchQuery && (
                                <button
                                    onClick={() => { setSearchQuery(''); setSelectedTag(null); }}
                                    className="absolute right-2 top-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-xs"
                                >
                                    ✕
                                </button>
                            )}
                        </div>

                        {/* 정렬 스위처 */}
                        <div className="flex items-center bg-gray-100 dark:bg-gray-700/80 p-0.5 rounded-xl text-xs font-bold">
                            <button
                                onClick={() => setSortOrder('latest')}
                                className={`px-2.5 py-1 rounded-lg transition-all ${
                                    sortOrder === 'latest'
                                        ? 'bg-white dark:bg-gray-600 text-indigo-600 dark:text-indigo-300 shadow-xs'
                                        : 'text-gray-500 dark:text-gray-400'
                                }`}
                            >
                                최신순
                            </button>
                            <button
                                onClick={() => setSortOrder('popular')}
                                className={`px-2.5 py-1 rounded-lg transition-all ${
                                    sortOrder === 'popular'
                                        ? 'bg-white dark:bg-gray-600 text-indigo-600 dark:text-indigo-300 shadow-xs'
                                        : 'text-gray-500 dark:text-gray-400'
                                }`}
                            >
                                인기순
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* ============================================================ */}
            {/* 메인 2컬럼 레이아웃: 피드 (좌) + 사이드 위젯 (우) */}
            {/* ============================================================ */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                
                {/* 1. 메인 피드 영역 (lg:col-span-8) */}
                <main className="lg:col-span-8 space-y-4">
                    {/* 🔥 이번주 인기글 (실제 추천글이 있을 때만 표시) */}
                    {weeklyTop && weeklyTop.length > 0 && (
                        <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/10 via-orange-500/5 to-transparent dark:from-amber-950/25 dark:via-orange-950/15 border border-amber-200/80 dark:border-amber-800/40 shadow-xs">
                            <div className="flex items-center justify-between mb-2.5">
                                <div className="flex items-center gap-2">
                                    <span className="text-lg">🔥</span>
                                    <h2 className="text-xs font-black text-gray-900 dark:text-white tracking-tight">
                                        이번주 인기글 TOP 3
                                    </h2>
                                </div>
                                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 rounded-full">
                                    WEEKLY BEST
                                </span>
                            </div>

                            <div className="space-y-1.5">
                                {weeklyTop.map((topPost, idx) => {
                                    const rankBadges = ['🥇', '🥈', '🥉'];
                                    return (
                                        <div
                                            key={topPost.id || idx}
                                            onClick={() => handleOpenPostDetail(topPost.id)}
                                            className="group flex items-center justify-between p-2.5 rounded-xl bg-white/90 dark:bg-gray-800/90 border border-amber-100 dark:border-gray-700 hover:border-amber-400 transition-all cursor-pointer"
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                                <span className="text-sm flex-shrink-0">{rankBadges[idx] || '⭐'}</span>
                                                <span className="text-xs font-bold text-gray-800 dark:text-gray-200 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                                                    {topPost.title}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-3 flex-shrink-0 text-[11px] text-gray-400 font-medium">
                                                <span className="flex items-center gap-1 text-rose-500 font-bold">
                                                    ❤️ {topPost.like_count || 0}
                                                </span>
                                                <span className="flex items-center gap-1">
                                                    💬 {topPost.comment_count || 0}
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* 피드 게시글 목록 */}
                    <div className="space-y-3.5">
                        {isLoading ? (
                            <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                                <div className="inline-block w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mb-3"></div>
                                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                    커뮤니티 글을 불러오는 중입니다...
                                </p>
                            </div>
                        ) : posts.length === 0 ? (
                            <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                                <div className="text-4xl mb-3">💬</div>
                                <h3 className="text-sm font-black text-slate-800 dark:text-slate-200 mb-1">
                                    등록된 게시글이 없습니다.
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                                    첫 번째 이야기를 등록하고 지혜를 나눠보세요!
                                </p>
                                <button
                                    onClick={handleOpenWriteModal}
                                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-sm"
                                >
                                    첫 글 쓰러 가기
                                </button>
                            </div>
                        ) : (
                            posts.map(post => (
                                <PostCard
                                    key={post.id}
                                    post={post}
                                    onClick={() => handleOpenPostDetail(post.id)}
                                    mySectorShares={mySectorShares}
                                />
                            ))
                        )}
                    </div>

                    {/* 페이지네이션 */}
                    {totalPages > 1 && (
                        <div className="flex items-center justify-center gap-1 pt-2">
                            <button
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                                이전
                            </button>
                            {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                                <button
                                    key={page}
                                    onClick={() => setCurrentPage(page)}
                                    className={`w-8 h-8 rounded-lg text-xs font-bold transition-all ${
                                        currentPage === page
                                            ? 'bg-indigo-600 text-white shadow-xs'
                                            : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                    }`}
                                >
                                    {page}
                                </button>
                            ))}
                            <button
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                                다음
                            </button>
                        </div>
                    )}
                </main>

                {/* ============================================================ */}
                {/* 3. 우측 사이드바 (내 프로필/활동, 추천글, 가이드) */}
                {/* ============================================================ */}
                {/* ============================================================ */}
                {/* 2. 우측 사이드바 (내 프로필/활동, 인기 태그, 커뮤니티 가이드) */}
                {/* ============================================================ */}
                <aside className="lg:col-span-4 space-y-4">
                    {/* 사용자 프로필 / 활동 카드 */}
                    <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-200/80 dark:border-gray-700 shadow-sm">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-black text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                내 활동 요약
                            </span>
                            {isAdmin && (
                                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500 text-white">
                                    🛡️ 관리자
                                </span>
                            )}
                        </div>

                        {currentUser ? (
                            <div>
                                <div className="flex items-center gap-3 mb-3">
                                    <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white font-black text-sm shadow-sm">
                                        {(userProfile?.nickname || currentUser.full_name || currentUser.email || 'U')[0].toUpperCase()}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="font-bold text-sm text-gray-900 dark:text-white truncate flex items-center gap-1.5">
                                            <span>{userProfile?.nickname || currentUser.full_name || currentUser.email?.split('@')[0]}</span>
                                            {userProfile?.nickname && (
                                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/50">
                                                    커스텀닉
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-[11px] text-gray-400 truncate">
                                            {currentUser.email}
                                        </div>
                                    </div>
                                </div>

                                {/* 대표 뱃지 상태 표시 */}
                                <div className="mb-3 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700/60 flex items-center justify-between text-xs">
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">대표 뱃지</span>
                                    <span className="font-bold text-indigo-600 dark:text-indigo-400 text-[11px] flex items-center gap-1">
                                        {(!userProfile?.selected_badge || userProfile?.selected_badge === 'tier') ? (
                                            <span>{userProfile?.tier_badge || userTier.icon} {userProfile?.tier_label || userTier.label}</span>
                                        ) : userProfile?.selected_badge === 'none' ? (
                                            <span>뱃지 숨김</span>
                                        ) : (
                                            <span>{BADGE_META_MAP[userProfile?.selected_badge]?.icon || ''} {BADGE_META_MAP[userProfile?.selected_badge]?.label || userProfile?.selected_badge}</span>
                                        )}
                                    </span>
                                </div>

                                <div className="grid grid-cols-2 gap-2 mb-3">
                                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-center">
                                        <div className="text-[10px] font-bold text-slate-400">전체 작성글</div>
                                        <div className="text-sm font-black text-slate-800 dark:text-slate-100 tabular-nums">
                                            {myPostCount}개
                                        </div>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-center">
                                        <div className="text-[10px] font-bold text-slate-400">보유 순자산</div>
                                        <div className="text-sm font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                                            {currentCalculation ? `${Math.round(currentCalculation.currentNet / 10000 * 10) / 10}억` : '-'}
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <button
                                        onClick={() => setIsProfileModalOpen(true)}
                                        className="w-full py-2 rounded-xl text-xs font-bold transition-all border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100/50 flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                        <span>프로필 & 뱃지 설정</span>
                                    </button>
                                    <button
                                        onClick={() => setMyPostsOnly(prev => !prev)}
                                        className={`w-full py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                                            myPostsOnly
                                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                                        }`}
                                    >
                                        {myPostsOnly ? '✓ 전체 글 보기' : '내가 쓴 글 모아보기'}
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="text-center py-3">
                                <div className="text-2xl mb-2">🔐</div>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mb-3 leading-relaxed">
                                    로그인 후 글/댓글 작성 및 자산 포트폴리오 스냅샷 공유 기능을 이용하실 수 있습니다.
                                </p>
                                <button
                                    onClick={onLogin}
                                    className="w-full py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-xs cursor-pointer"
                                >
                                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                                    </svg>
                                    Google로 로그인
                                </button>
                            </div>
                        )}
                    </div>

                    {/* 인기 태그 칩 (실제 태그가 등록된 글이 있을 때만 표시) */}
                    {popularTags.length > 0 && (
                        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200/80 dark:border-gray-700 shadow-sm">
                            <div className="flex items-center justify-between mb-2.5 px-1">
                                <span className="text-xs font-black text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                    🏷️ 인기 태그
                                </span>
                                {selectedTag && (
                                    <button
                                        onClick={() => setSelectedTag(null)}
                                        className="text-[10px] text-indigo-500 hover:underline font-bold"
                                    >
                                        초기화
                                    </button>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {popularTags.map((tag, idx) => {
                                    const isSelected = selectedTag === tag;
                                    return (
                                        <button
                                            key={idx}
                                            onClick={() => {
                                                setSelectedTag(isSelected ? null : tag);
                                                setCurrentPage(1);
                                            }}
                                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                                                isSelected
                                                    ? 'bg-indigo-600 text-white shadow-xs'
                                                    : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-indigo-50 dark:hover:bg-gray-600'
                                            }`}
                                        >
                                            #{tag}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* 커뮤니티 이용 수칙 */}
                    <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 text-[11px] text-gray-500 dark:text-gray-400 space-y-2">
                        <div className="font-black text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                            <span>📜</span> 커뮤니티 가이드
                        </div>
                        <p className="leading-relaxed">
                            • 상호 존중과 배려를 바탕으로 건설적인 금융/재테크 지식을 나눠주세요.
                        </p>
                        <p className="leading-relaxed">
                            • 자산 포트폴리오 스냅샷은 사용자가 직접 입력한 계산 데이터를 바탕으로 공유되는 참고용 정보입니다.
                        </p>
                        <p className="leading-relaxed">
                            • 욕설, 비방, 불법 리딩방 홍보 등 부적절한 게시글은 관리자에 의해 무통보 삭제됩니다.
                        </p>
                    </div>
                </aside>

            </div>

            {/* ============================================================ */}
            {/* ============================================================ */}
            {/* 게시글 작성 및 수정 모달 */}
            {/* ============================================================ */}
            <PostWriteModal
                isOpen={isWriteModalOpen}
                onClose={() => {
                    setIsWriteModalOpen(false);
                    setEditingPost(null);
                }}
                onSubmit={handlePostCreated}
                editingPost={editingPost}
                currentUser={currentUser}
                isAdmin={isAdmin}
                currentAppData={currentAppData}
                currentCalculation={currentCalculation}
                supabase={supabase}
                onUpdateAppDataField={onUpdateAppDataField}
            />

            {/* ============================================================ */}
            {/* 게시글 상세 모달 */}
            {/* ============================================================ */}
            <PostDetailModal
                isOpen={isDetailModalOpen}
                postId={selectedPostId}
                onClose={() => {
                    setIsDetailModalOpen(false);
                    setSelectedPostId(null);
                }}
                currentUser={currentUser}
                isAdmin={isAdmin}
                supabase={supabase}
                mySectorShares={mySectorShares}
                onPostDeleted={(deletedId) => {
                    handlePostDeleted(deletedId);
                    loadMyPostCount();
                }}
                onLikeToggled={handleLikeToggled}
                onEditPost={handleStartEditPost}
            />

            {/* 비로그인 등록 시 인앱 안내 모달 (window.confirm 대체) */}
            {pendingGuestSubmit && (
                <div
                    className="fixed inset-0 z-[10001] flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px] animate-in fade-in duration-150"
                    onMouseDown={(e) => { if (e.target === e.currentTarget) setPendingGuestSubmit(null); }}
                >
                    <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4">
                        <div className="space-y-1">
                            <h3 className="text-sm font-black text-slate-900 dark:text-white">로그인이 필요합니다</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                                커뮤니티 서버에 정식 등록하려면 로그인해 주세요. 로그인 없이 현재 브라우저에만 임시 저장해 미리보기 테스트를 할 수도 있습니다.
                            </p>
                        </div>
                        <div className="flex flex-col gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setPendingGuestSubmit(null);
                                    if (onLogin) onLogin();
                                }}
                                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                                로그인하고 정식 등록하기
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    const payload = pendingGuestSubmit;
                                    setPendingGuestSubmit(null);
                                    try {
                                        await finalizePostSubmit({
                                            postInputData: payload.postInputData,
                                            isEdit: payload.isEdit,
                                            userId: 'local-guest-test',
                                            authorName: payload.authorName === '익명' ? '로컬 테스터' : payload.authorName,
                                            authorEmail: null
                                        });
                                    } catch (err) {
                                        console.error(err);
                                    }
                                }}
                                className="w-full py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
                            >
                                로컬 브라우저에 임시 저장 (테스트)
                            </button>
                            <button
                                type="button"
                                onClick={() => setPendingGuestSubmit(null)}
                                className="w-full py-1.5 text-[11px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            >
                                취소
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ============================================================ */}
            {/* 👤 커뮤니티 프로필 & 뱃지 설정 모달 (실시간 소급적용) */}
            {/* ============================================================ */}
            <ProfileSettingsModal
                isOpen={isProfileModalOpen}
                onClose={() => setIsProfileModalOpen(false)}
                currentUser={currentUser}
                userProfile={userProfile}
                supabase={supabase}
                currentCalculation={currentCalculation}
                currentAppData={currentAppData}
                onProfileUpdated={(updated) => {
                    setUserProfile(updated);
                    loadPosts();
                    loadWeeklyTop();
                }}
                showToast={showToast}
            />
        </div>
    );
}
