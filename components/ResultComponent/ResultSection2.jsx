import {
    Button, useMediaQuery, Grid2, Box, Typography, Container, Card, CardContent, IconButton, Chip, Fade, Skeleton
} from "@mui/material";
import React, { useEffect, useState } from "react";
import Network from '@/lib/Netwrok';
import { BASE_URL } from '@/constant/endpoints';
import ScheduleIcon from '@mui/icons-material/Schedule';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutline';
import ArticleIcon from '@mui/icons-material/Article';
import Endpoints from '@/constant/endpoints';
import FolderIcon from '@mui/icons-material/Folder';
import AudiotrackIcon from '@mui/icons-material/Audiotrack';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import PlayCircleIcon from '@mui/icons-material/PlayCircle';
import ContentPreview from '../FreeResourcesSection/ContentPreview';
import ImageIcon from '@mui/icons-material/Image';
import CloseIcon from '@mui/icons-material/Close';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import TrophyIcon from '@mui/icons-material/EmojiEvents';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import instId from "@/constant/instId";

const toUrlSegment = (value) =>
    String(value || '')
        .trim()
        .replace(/\s+/g, '-')
        .replace(/[^a-zA-Z0-9-]/g, '')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '');

const getSlugsFromUrl = () => {
    if (typeof window === 'undefined') return [];
    return (window.location.pathname || '')
        .replace(/^\/result\/?/, '')
        .split('/')
        .filter(Boolean)
        .map((segment) => {
            try { return decodeURIComponent(segment); } catch { return segment; }
        });
};

const ResultSection2 = () => {

    // const instId = 120;
    const isMobile = useMediaQuery("(min-width:600px)");
    const [coursesList, setCoursesList] = useState([]);
    const [selectedSceduleList, setSelectedSceduleList] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedCourse, setSelectedCourse] = useState(null);
    const [navigationStack, setNavigationStack] = useState([]);
    const [originalCourseId, setOriginalCourseId] = useState(null);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [previewItem, setPreviewItem] = useState(null);
    const [imagePreviewOpen, setImagePreviewOpen] = useState(false);
    const [imagePreviewSrc, setImagePreviewSrc] = useState(null);
    const [imagePreviewList, setImagePreviewList] = useState([]);
    const [imagePreviewIndex, setImagePreviewIndex] = useState(0);
    const [imageZoom, setImageZoom] = useState(1);
    const [parentName, setParentName] = useState('');

    useEffect(() => {
        window.scrollTo(0, 0);

        const init = async () => {
            const slugs = getSlugsFromUrl();

            if (slugs.length > 0) {
                const courseId = await findResultCourseId();
                if (courseId) {
                    await navigateBySlugs(courseId, slugs);
                    return;
                }
            }

            let courseId = null;
            let parentId = null;
            let folder = null;
            let year = null;

            try {
                const stored = sessionStorage.getItem('resultParams');
                if (stored) {
                    const parsed = JSON.parse(stored);
                    courseId = parsed?.courseId ?? null;
                    parentId = parsed?.parentId ?? null;
                    folder = parsed?.folder ?? null;
                    year = parsed?.year ?? null;
                }
            } catch (error) {
                console.error('Error reading result params:', error);
            }

            sessionStorage.removeItem('resultParams');

            if (courseId && parentId) {
                await applyResultParams(courseId, parentId, folder, year);
            } else {
                const resultCourseId = await findResultCourseId();
                if (resultCourseId) {
                    await navigateBySlugs(resultCourseId, []);
                } else {
                    getAllCourses();
                }
            }
        };

        init();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Re-run when a new result is selected from the navbar while already on /result
    useEffect(() => {
        const handleResultParamsChanged = (event) => {
            const { courseId, parentId, folder, year } = event.detail || {};
            if (courseId && parentId) {
                applyResultParams(courseId, parentId, folder, year);
            }
        };

        window.addEventListener('resultParamsChanged', handleResultParamsChanged);
        return () => window.removeEventListener('resultParamsChanged', handleResultParamsChanged);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Keep state in sync with browser back/forward navigation
    useEffect(() => {
        const handlePopState = () => {
            const slugs = getSlugsFromUrl();
            const courseId = originalCourseId;
            const apply = (id) => {
                if (id) {
                    navigateBySlugs(id, slugs);
                } else {
                    setLoading(false);
                    setSelectedSceduleList([]);
                }
            };
            if (courseId) {
                apply(courseId);
            } else {
                findResultCourseId().then(apply);
            }
        };

        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [originalCourseId]);

    // Auto-select first course when coursesList loads
    useEffect(() => {
        if (coursesList.length > 0 && !selectedCourse) {
            const firstCourse = coursesList[0];
            setSelectedCourse(firstCourse);
            setOriginalCourseId(firstCourse.id);
            setNavigationStack([firstCourse]);
            getMergedSchedules(firstCourse.id, 0);
        }
    }, [coursesList]);

    const getAllCourses = async () => {
        try {
            setLoading(true);
            const response = await Network.fetchCourses(instId.instId);
            const course = response?.courses || [];

            const filteredCourses = course.filter(course =>
                course?.active === true &&
                (course?.name || course?.title || '').trim().toLowerCase() === 'website results'
            );
            setCoursesList(filteredCourses);
        } catch (error) {
            console.error("Error fetching courses:", error);
            setCoursesList([]);
        } finally {
            setLoading(false);
        }
    };

    const getMergedSchedules = async (courseId, parentId = 0) => {
        try {
            setLoading(true);
            const response = await Network.fetchScheduleApi(courseId, parentId);
            setParentName(response?.parentName || '');
            if (response?.contentList) {
                const activeSchedules = response.contentList.filter(item => item.active === true);
                setSelectedSceduleList(activeSchedules);
            } else {
                setSelectedSceduleList([]);
            }
        } catch (error) {
            console.error("Error fetching course schedules:", error);
            setSelectedSceduleList([]);
        } finally {
            setLoading(false);
        }
    };

    const findResultCourseId = async () => {
        try {
            const response = await Network.fetchCourses(instId.instId);
            const courses = response?.courses || [];
            const target = courses.find(
                (c) => (c?.name || c?.title || '').trim().toLowerCase() === 'website results'
            );
            return target?.id || null;
        } catch (error) {
            console.error('Error finding result course:', error);
            return null;
        }
    };

    const collectImagesRecursive = async (courseId, parentId, depth = 0) => {
        if (depth > 6) return [];
        const response = await Network.fetchScheduleApi(courseId, parentId);
        const list = (response?.contentList || []).filter((it) => it?.active !== false);
        const images = [];
        const childIds = [];
        for (const item of list) {
            const isImage =
                item?.entityType === 'image' ||
                ((item?.thumb || item?.image || item?.url) && item?.entityType !== 'folder');
            if (isImage) {
                images.push(item);
            } else if (item?.id != null) {
                childIds.push(item.id);
            }
        }
        const childImages = await Promise.all(
            childIds.map((id) => collectImagesRecursive(courseId, id, depth + 1))
        );
        return [...images, ...childImages.flat()];
    };

    const navigateBySlugs = async (courseId, slugs = []) => {
        setLoading(true);
        try {
            const stack = [{ id: courseId }];
            let parentId = 0;

            for (const slug of slugs) {
                const response = await Network.fetchScheduleApi(courseId, parentId);
                const list = (response?.contentList || []).filter((it) => it?.active !== false);
                const match = list.find(
                    (it) => toUrlSegment(it?.title || it?.name).toLowerCase() === toUrlSegment(slug).toLowerCase()
                );
                if (!match) break;
                stack.push(match);
                parentId = match.id;
            }

            const images = await collectImagesRecursive(courseId, parentId);
            const last = stack[stack.length - 1];
            setOriginalCourseId(courseId);
            setNavigationStack(stack);
            setSelectedCourse(last);
            setSelectedSceduleList(images);
        } catch (error) {
            console.error('Error loading result images:', error);
            setSelectedSceduleList([]);
        } finally {
            setLoading(false);
        }
    };

    const syncUrl = (stack) => {
        const segments = (stack || [])
            .slice(1)
            .map((item) => toUrlSegment(item?.title || item?.name))
            .filter(Boolean);
        const path = segments.length ? `/result/${segments.join('/')}` : '/result';
        if (typeof window !== 'undefined' && window.location.pathname !== path) {
            window.history.pushState(null, '', path);
        }
    };

    const applyResultParams = async (courseId, parentId, folder, year) => {
        setLoading(true);
        try {
            setOriginalCourseId(courseId);
            const folderTitle = folder?.title || folder?.name;
            const yearTitle = year?.title || year?.name || parentName;
            const stack = [{ id: courseId }];
            if (folderTitle) {
                stack.push({ id: folder?.id, title: folderTitle, name: folderTitle });
            }
            stack.push({ id: parentId, title: yearTitle || '', name: yearTitle || '' });
            setNavigationStack(stack);
            setSelectedCourse({ id: parentId, title: yearTitle || '', name: yearTitle || '' });
            const images = await collectImagesRecursive(courseId, parentId);
            setSelectedSceduleList(images);
            const segments = stack.slice(1).map((it) => toUrlSegment(it?.title || it?.name)).filter(Boolean);
            const path = segments.length ? `/result/${segments.join('/')}` : '/result';
            if (typeof window !== 'undefined' && window.location.pathname !== path) {
                window.history.pushState(null, '', path);
            }
        } catch (error) {
            console.error('Error loading result images:', error);
            setSelectedSceduleList([]);
        } finally {
            setLoading(false);
        }
    };

    const handleCardClick = (item) => {
        const newStack = [...navigationStack, item];
        setNavigationStack(newStack);
        setSelectedCourse(item);

        const courseId = originalCourseId || item.id;
        if (!originalCourseId) {
            setOriginalCourseId(item.id);
        }

        const parentId = navigationStack.length > 0 ? item.id : 0;
        getMergedSchedules(courseId, parentId);
        syncUrl(newStack);
    };

    const handleBackClick = () => {
        if (navigationStack.length > 1) {
            const previousStack = navigationStack.slice(0, -1);
            const slugs = previousStack
                .slice(1)
                .map((item) => toUrlSegment(item?.title || item?.name))
                .filter(Boolean);
            navigateBySlugs(originalCourseId, slugs);
            syncUrl(previousStack);
        } else if (navigationStack.length === 1 && originalCourseId) {
            navigateBySlugs(originalCourseId, []);
            syncUrl([]);
        } else {
            setNavigationStack([]);
            setSelectedCourse(null);
            setSelectedSceduleList([]);
            setOriginalCourseId(null);
            syncUrl([]);
        }
    };

    const handleNavigateToItem = (item) => {
        const itemIndex = navigationStack.findIndex(nav => nav.id === item.id);
        if (itemIndex !== -1) {
            const newStack = navigationStack.slice(0, itemIndex + 1);
            setNavigationStack(newStack);
            setSelectedCourse(item);

            const parentId = newStack.length > 1 ? item.id : 0;
            getMergedSchedules(originalCourseId, parentId);
            syncUrl(newStack);
        }
    };

    const handleOpenPreview = (item, e) => {
        if (e) {
            e.stopPropagation();
        }

        if (item?.entityType === 'image') {
            const imageUrl = item?.thumb || item?.image || item?.url;
            if (imageUrl) {
                const images = (selectedSceduleList || [])
                    .filter((listItem) => listItem?.entityType === 'image')
                    .map((listItem) => {
                        const rawUrl = listItem?.thumb || listItem?.image || listItem?.url;
                        if (!rawUrl) return null;
                        return rawUrl.startsWith('http') ? rawUrl : Endpoints.mediaBaseUrl + rawUrl;
                    })
                    .filter(Boolean);

                const fullImageUrl = imageUrl.startsWith('http') ? imageUrl : Endpoints.mediaBaseUrl + imageUrl;
                const startIndex = Math.max(0, images.indexOf(fullImageUrl));

                setImagePreviewList(images);
                setImagePreviewIndex(startIndex);
                setImagePreviewSrc(fullImageUrl);
                setImageZoom(1);
                setImagePreviewOpen(true);
            }
            return;
        }

        if (item?.entityType === 'blog') {
            const params = new URLSearchParams({
                courseId: selectedCourse?.parentCourseId || originalCourseId,
                parentId: selectedCourse?.id || 0,
                blogName: item.title
            });
            window.open(`/blog?${params.toString()}`, '_blank');
        } else {
            setPreviewItem(item);
            setPreviewOpen(true);
        }
    };

    const zoomIn = (e) => {
        e?.stopPropagation?.();
        setImageZoom((prev) => Math.min(prev + 0.25, 4));
    };

    const zoomOut = (e) => {
        e?.stopPropagation?.();
        setImageZoom((prev) => Math.max(prev - 0.25, 1));
    };

    const getItemIcon = (entityType) => {
        switch (entityType) {
            case 'video':
                return <PlayCircleOutlineIcon sx={{ color: '#FFD700' }} />;
            case 'note':
                return <PictureAsPdfIcon sx={{ color: '#FFD700' }} />;
            case 'blog':
                return <ArticleIcon sx={{ color: '#FFD700' }} />;
            case 'audio':
                return <AudiotrackIcon sx={{ color: '#FFD700' }} />;
            case 'folder':
                return <FolderIcon sx={{ color: '#FFD700' }} />;
            case 'quiz':
                return <FolderIcon sx={{ color: '#FFD700' }} />;
            case 'image':
                return <ImageIcon sx={{ color: '#FFD700' }} />;
            default:
                return <ScheduleIcon sx={{ color: '#FFD700' }} />;
        }
    };

    const getItemType = (entityType) => {
        switch (entityType) {
            case 'video':
                return 'Video';
            case 'note':
                return 'Notes';
            case 'blog':
                return 'Blog';
            case 'audio':
                return 'Audio';
            case 'folder':
                return 'Folder';
            case 'quiz':
                return 'Quiz';
            case 'image':
                return 'Image';
            default:
                return 'Resource';
        }
    };

    const imageItems = (selectedSceduleList || []).filter(
        (item) =>
            item?.entityType === 'image' ||
            ((item?.thumb || item?.image || item?.url) && item?.entityType !== 'folder')
    );

    return (
        <Box>
            {/* Display Schedules or Courses */}
            {selectedCourse ? (
                <>
                    {/* Schedule Items */}
                    {loading ? (
                        <Grid2 container spacing={3}>
                            {Array.from({ length: 6 }).map((_, index) => (
                                <Grid2 size={{ xs: 12, md: 6, lg: 4 }} key={index}>
                                    <Skeleton
                                        variant="rectangular"
                                        sx={{
                                            height: 200,
                                            borderRadius: '20px',
                                            background: 'rgba(255, 255, 255, 0.05)',
                                        }}
                                    />
                                </Grid2>
                            ))}
                        </Grid2>
                    ) : selectedSceduleList?.length > 0 ? (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 10, py: 10, maxWidth: '1280px', mx: 'auto', px: { xs: '16px', sm: '24px', lg: '32px' } }}>
                            {imageItems.map((item) => {
                                const rawUrl = item?.thumb || item?.image || item?.url;
                                if (!rawUrl) return null;
                                const fullUrl = rawUrl.startsWith('http')
                                    ? rawUrl
                                    : Endpoints.mediaBaseUrl + rawUrl;
                                return (
                                    <img
                                        key={item.id}
                                        src={fullUrl}
                                        alt={item?.title || item?.name || 'Result'}
                                        onClick={(e) => handleOpenPreview(item, e)}
                                        style={{
                                            width: '90%',
                                            maxWidth: '1000px',
                                            height: 'auto',
                                            // maxHeight: '480px',
                                            // objectFit: 'contain',
                                            display: 'block',
                                            margin: '0 auto',
                                            borderRadius: '12px',
                                            cursor: 'pointer',
                                        }}
                                    />
                                );
                            })}
                        </Box>
                    ) : (
                        <Box
                            sx={{
                                textAlign: 'center',
                                py: 12,
                                background: 'rgba(255, 255, 255, 0.05)',
                                backdropFilter: 'blur(10px)',
                                borderRadius: '20px',
                                border: '1px solid rgba(255, 255, 255, 0.1)',
                            }}
                        >
                            <TrophyIcon sx={{ fontSize: 80, color: 'rgba(255, 215, 0, 0.3)', mb: 3 }} />
                            <Typography
                                variant="h4"
                                sx={{
                                    color: 'rgba(255, 255, 255, 0.7)',
                                    fontWeight: 600,
                                    mb: 2
                                }}
                            >
                                No Results Available
                            </Typography>
                            <Typography
                                variant="body1"
                                sx={{
                                    color: 'rgba(255, 255, 255, 0.5)',
                                    maxWidth: '400px',
                                    mx: 'auto'
                                }}
                            >
                                There are no results for this category at the moment.
                            </Typography>
                        </Box>
                    )}
                </>
            ) : (
                <>
                    {/* Courses Cards */}
                    {loading ? (
                        <Grid2 container spacing={3}>
                            {Array.from({ length: 6 }).map((_, index) => (
                                <Grid2 size={{ xs: 12, sm: 6, md: 4, lg: 3 }} key={index}>
                                    <Skeleton
                                        variant="rectangular"
                                        sx={{
                                            height: 250,
                                            borderRadius: '20px',
                                            background: 'rgba(255, 255, 255, 0.05)',
                                        }}
                                    />
                                </Grid2>
                            ))}
                        </Grid2>
                    ) : coursesList?.length > 0 ? (
                        <Grid2 container spacing={3}>
                            {coursesList.map((item, index) => (
                                <Grid2 size={{ xs: 12, sm: 6, md: 4, lg: 3 }} key={index}>
                                    <Fade in={true} timeout={300 + index * 100}>
                                        <Card
                                            sx={{
                                                height: '100%',
                                                borderRadius: '20px',
                                                background: 'rgba(255, 255, 255, 0.05)',
                                                backdropFilter: 'blur(25px)',
                                                border: '1px solid rgba(255, 255, 255, 0.1)',
                                                boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
                                                transition: 'all 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
                                                cursor: 'pointer',
                                                position: 'relative',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                overflow: 'hidden',
                                                '&:hover': {
                                                    transform: 'translateY(-15px)',
                                                    boxShadow: '0 25px 50px rgba(255, 215, 0, 0.2), 0 0 30px rgba(255, 215, 0, 0.15)',
                                                    background: 'rgba(255, 255, 255, 0.08)',
                                                    border: '1px solid rgba(255, 215, 0, 0.3)',
                                                    '& .action-button': {
                                                        transform: 'scale(1.05)',
                                                    },
                                                    '& .course-image': {
                                                        transform: 'scale(1.1)',
                                                    },
                                                },
                                                '&::before': {
                                                    content: '""',
                                                    position: 'absolute',
                                                    top: 0,
                                                    left: 0,
                                                    right: 0,
                                                    bottom: 0,
                                                    background: 'linear-gradient(135deg, rgba(255, 215, 0, 0.02) 0%, rgba(255, 165, 0, 0.02) 100%)',
                                                    pointerEvents: 'none',
                                                },
                                            }}
                                            onClick={() => handleCardClick(item)}
                                        >
                                            {item?.logo && (
                                                <Box
                                                    sx={{
                                                        position: 'relative',
                                                        width: '100%',
                                                        height: '200px',
                                                        overflow: 'hidden',
                                                        borderRadius: '20px 20px 0 0'
                                                    }}
                                                >
                                                    <img
                                                        className="course-image"
                                                        src={`${Endpoints.mediaBaseUrl + item?.logo}`}
                                                        alt={`${item?.title || item?.name || 'Result course'} cover`}
                                                        style={{
                                                            width: '100%',
                                                            height: '100%',
                                                            objectFit: 'cover',
                                                            objectPosition: 'center',
                                                            display: 'block',
                                                            transition: 'transform 0.5s ease',
                                                        }}
                                                    />
                                                    <Box
                                                        sx={{
                                                            position: 'absolute',
                                                            top: 0,
                                                            left: 0,
                                                            right: 0,
                                                            bottom: 0,
                                                            background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.5) 100%)',
                                                        }}
                                                    />
                                                </Box>
                                            )}

                                            <CardContent sx={{ p: 3, flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                                                <Box>
                                                    <Typography
                                                        variant="h6"
                                                        sx={{
                                                            color: '#fff',
                                                            fontWeight: 700,
                                                            mb: 2,
                                                            lineHeight: 1.4,
                                                            display: '-webkit-box',
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: 'vertical',
                                                            overflow: 'hidden',
                                                            fontSize: '1.1rem',
                                                        }}
                                                    >
                                                        {item?.title}
                                                    </Typography>
                                                </Box>

                                                <Box
                                                    sx={{
                                                        display: 'flex',
                                                        justifyContent: 'flex-end',
                                                        alignItems: 'center',
                                                    }}
                                                >
                                                    <IconButton
                                                        className="action-button"
                                                        sx={{
                                                            background: 'rgba(255, 215, 0, 0.1)',
                                                            border: '1px solid rgba(255, 215, 0, 0.3)',
                                                            color: '#FFD700',
                                                            transition: 'all 0.3s ease',
                                                            '&:hover': {
                                                                background: 'rgba(255, 215, 0, 0.2)',
                                                            },
                                                        }}
                                                    >
                                                        <ArrowForwardIcon />
                                                    </IconButton>
                                                </Box>
                                            </CardContent>
                                        </Card>
                                    </Fade>
                                </Grid2>
                            ))}
                        </Grid2>
                    ) : (
                        <Box
                            sx={{
                                textAlign: 'center',
                                py: 12,
                                background: 'rgba(255, 255, 255, 0.05)',
                                backdropFilter: 'blur(10px)',
                                borderRadius: '20px',
                                border: '1px solid rgba(255, 255, 255, 0.1)',
                            }}
                        >
                            <TrophyIcon sx={{ fontSize: 80, color: 'rgba(255, 215, 0, 0.3)', mb: 3 }} />
                            <Typography
                                variant="h4"
                                sx={{
                                    color: 'rgba(255, 255, 255, 0.7)',
                                    fontWeight: 600,
                                    mb: 2
                                }}
                            >
                                No Results Available
                            </Typography>
                            <Typography
                                variant="body1"
                                sx={{
                                    color: 'rgba(255, 255, 255, 0.5)',
                                    maxWidth: '400px',
                                    mx: 'auto'
                                }}
                            >
                                There are no results available at the moment. Check back soon for updates.
                            </Typography>
                        </Box>
                    )}
                </>
            )}

            {/* Content Preview Dialog */}
            <ContentPreview
                open={previewOpen}
                onClose={() => setPreviewOpen(false)}
                item={previewItem}
            />

            {/* Full-Screen Image Preview Dialog */}
            {imagePreviewOpen && (
                <Box
                    onClick={() => setImagePreviewOpen(false)}
                    sx={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(0, 0, 0, 0.95)',
                        zIndex: 9999,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 2,
                        cursor: 'zoom-out',
                    }}
                >
                    {/* Prev/Next Controls */}
                    {imagePreviewList.length > 1 && (
                        <>
                            <IconButton
                                onClick={(e) => {
                                    e.stopPropagation();
                                    const nextIndex = (imagePreviewIndex - 1 + imagePreviewList.length) % imagePreviewList.length;
                                    setImagePreviewIndex(nextIndex);
                                    setImagePreviewSrc(imagePreviewList[nextIndex]);
                                    setImageZoom(1);
                                }}
                                sx={{
                                    position: 'absolute',
                                    left: { xs: 8, md: 24 },
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    backgroundColor: 'rgba(255, 215, 0, 0.15)',
                                    backdropFilter: 'blur(10px)',
                                    color: '#FFD700',
                                    '&:hover': {
                                        backgroundColor: 'rgba(255, 215, 0, 0.25)',
                                    },
                                    zIndex: 10000,
                                }}
                            >
                                <ArrowForwardIcon sx={{ fontSize: 32, transform: 'rotate(180deg)' }} />
                            </IconButton>

                            <IconButton
                                onClick={(e) => {
                                    e.stopPropagation();
                                    const nextIndex = (imagePreviewIndex + 1) % imagePreviewList.length;
                                    setImagePreviewIndex(nextIndex);
                                    setImagePreviewSrc(imagePreviewList[nextIndex]);
                                    setImageZoom(1);
                                }}
                                sx={{
                                    position: 'absolute',
                                    right: { xs: 8, md: 24 },
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    backgroundColor: 'rgba(255, 215, 0, 0.15)',
                                    backdropFilter: 'blur(10px)',
                                    color: '#FFD700',
                                    '&:hover': {
                                        backgroundColor: 'rgba(255, 215, 0, 0.25)',
                                    },
                                    zIndex: 10000,
                                }}
                            >
                                <ArrowForwardIcon sx={{ fontSize: 32 }} />
                            </IconButton>
                        </>
                    )}

                    <IconButton
                        onClick={(e) => {
                            e.stopPropagation();
                            setImagePreviewOpen(false);
                        }}
                        sx={{
                            position: 'absolute',
                            top: 20,
                            right: 20,
                            backgroundColor: 'rgba(255, 215, 0, 0.15)',
                            backdropFilter: 'blur(10px)',
                            color: '#FFD700',
                            '&:hover': {
                                backgroundColor: 'rgba(255, 215, 0, 0.25)',
                            },
                            zIndex: 10000,
                        }}
                    >
                        <CloseIcon sx={{ fontSize: 32 }} />
                    </IconButton>

                    <Box
                        sx={{
                            position: 'absolute',
                            top: 20,
                            right: 84,
                            display: 'flex',
                            gap: 1,
                            zIndex: 10000,
                        }}
                    >
                        <IconButton
                            onClick={(e) => zoomOut(e)}
                            sx={{
                                backgroundColor: 'rgba(255, 215, 0, 0.15)',
                                backdropFilter: 'blur(10px)',
                                color: '#FFD700',
                                '&:hover': { backgroundColor: 'rgba(255, 215, 0, 0.25)' },
                            }}
                        >
                            <ZoomOutIcon />
                        </IconButton>
                        <IconButton
                            onClick={(e) => zoomIn(e)}
                            sx={{
                                backgroundColor: 'rgba(255, 215, 0, 0.15)',
                                backdropFilter: 'blur(10px)',
                                color: '#FFD700',
                                '&:hover': { backgroundColor: 'rgba(255, 215, 0, 0.25)' },
                            }}
                        >
                            <ZoomInIcon />
                        </IconButton>
                    </Box>

                    <Box
                        component="img"
                        src={imagePreviewSrc}
                        alt="Full screen preview"
                        onClick={(e) => e.stopPropagation()}
                        sx={{
                            maxWidth: '95%',
                            maxHeight: '95%',
                            objectFit: 'contain',
                            borderRadius: '8px',
                            boxShadow: '0 10px 50px rgba(0, 0, 0, 0.5)',
                            cursor: 'default',
                            transform: `scale(${imageZoom})`,
                            transition: 'transform 0.2s ease',
                        }}
                    />

                    {/* Thumbnail Strip */}
                    {imagePreviewList.length > 1 && (
                        <Box
                            onClick={(e) => e.stopPropagation()}
                            sx={{
                                position: 'absolute',
                                bottom: { xs: 12, md: 24 },
                                left: '50%',
                                transform: 'translateX(-50%)',
                                display: 'flex',
                                gap: 1,
                                px: 2,
                                py: 1,
                                borderRadius: '16px',
                                backgroundColor: 'rgba(0, 0, 0, 0.55)',
                                backdropFilter: 'blur(8px)',
                                maxWidth: '90%',
                                overflowX: 'auto',
                                zIndex: 10000,
                            }}
                        >
                            {imagePreviewList.map((thumb, idx) => (
                                <Box
                                    key={`${thumb}-${idx}`}
                                    component="img"
                                    src={thumb}
                                    alt={`Preview ${idx + 1}`}
                                    onClick={() => {
                                        setImagePreviewIndex(idx);
                                        setImagePreviewSrc(thumb);
                                    }}
                                    sx={{
                                        width: 56,
                                        height: 40,
                                        objectFit: 'cover',
                                        borderRadius: '8px',
                                        border: idx === imagePreviewIndex ? '2px solid #FFD700' : '1px solid rgba(255, 255, 255, 0.2)',
                                        opacity: idx === imagePreviewIndex ? 1 : 0.7,
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease',
                                        '&:hover': {
                                            opacity: 1,
                                        },
                                    }}
                                />
                            ))}
                        </Box>
                    )}
                </Box>
            )}
        </Box>
    );
};

export default ResultSection2;



