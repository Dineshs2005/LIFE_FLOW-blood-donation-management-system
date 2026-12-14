package com.lifeflow.service;

import com.lifeflow.dto.DashboardDtos;
import com.lifeflow.dto.PageResponse;
import com.lifeflow.entity.Notification;
import com.lifeflow.entity.User;
import com.lifeflow.exception.ResourceNotFoundException;
import com.lifeflow.exception.UnauthorizedAccessException;
import com.lifeflow.mapper.LifeFlowMapper;
import com.lifeflow.repository.NotificationRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final LifeFlowMapper mapper;

    public NotificationService(NotificationRepository notificationRepository, LifeFlowMapper mapper) {
        this.notificationRepository = notificationRepository;
        this.mapper = mapper;
    }

    @Transactional
    public void notifyUser(User user, String title, String message, String category) {
        Notification notification = new Notification();
        notification.setUser(user);
        notification.setTitle(title);
        notification.setMessage(message);
        notification.setCategory(category);
        notification.setRead(false);
        notificationRepository.save(notification);
    }

    @Transactional
    public void notifyUserIdempotent(User user, String title, String message, String category, String dedupKey) {
        if (dedupKey != null && notificationRepository.existsByDedupKey(dedupKey)) {
            return;
        }
        Notification notification = new Notification();
        notification.setUser(user);
        notification.setTitle(title);
        notification.setMessage(message);
        notification.setCategory(category);
        notification.setRead(false);
        notification.setDedupKey(dedupKey);
        notificationRepository.save(notification);
    }

    @Transactional(readOnly = true)
    public PageResponse<DashboardDtos.NotificationDto> getMyNotifications(User user, Pageable pageable) {
        Page<DashboardDtos.NotificationDto> page = notificationRepository
                .findByUserIdOrderByCreatedAtDesc(user.getId(), pageable)
                .map(mapper::toNotificationDto);
        return mapper.toPageResponse(page);
    }

    @Transactional
    public DashboardDtos.NotificationDto markAsRead(Long notificationId, User currentUser) {
        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));

        if (!notification.getUser().getId().equals(currentUser.getId())) {
            throw new UnauthorizedAccessException("Cannot modify another user's notification");
        }
        notification.setRead(true);
        return mapper.toNotificationDto(notificationRepository.save(notification));
    }
}
